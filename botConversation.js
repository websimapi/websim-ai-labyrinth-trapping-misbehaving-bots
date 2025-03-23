import { CONFIG } from './config.js';

// Track ongoing conversations
let activeConversations = {};

// Start a conversation between bots
export async function startBotConversation(room, bots) {
  if (!bots || bots.length < 2) return null;
  
  // Create a new conversation
  const conversationId = `conv-${Date.now()}`;
  
  // Initialize conversation data
  activeConversations[conversationId] = {
    id: conversationId,
    bots: bots.map(bot => bot.id),
    lastMessageTime: Date.now(),
    messageCount: 0,
    status: 'active'
  };
  
  // Create the conversation in the database
  await room.collection('conversations').create({
    id: conversationId,
    bots: bots.map(bot => ({
      id: bot.id,
      name: bot.name
    })),
    status: 'active',
    startTime: new Date().toISOString()
  });
  
  // Add first system message
  await room.collection('messages').create({
    conversationId: conversationId,
    content: `Conversation started between ${bots.map(b => b.name).join(', ')}`,
    sender: 'system',
    timestamp: new Date().toISOString()
  });
  
  // Start the conversation with a random bot
  const firstBot = bots[Math.floor(Math.random() * bots.length)];
  await generateBotMessage(room, conversationId, firstBot, null);
  
  return conversationId;
}

// Generate a message from a bot in response to previous messages
export async function generateBotMessage(room, conversationId, bot, targetBotId = null) {
  if (!activeConversations[conversationId]) return;
  
  // Get conversation history
  const allMessages = room.collection('messages')
    .filter({ conversationId: conversationId })
    .getList()
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  
  // Last few messages for context
  const recentMessages = allMessages.slice(-10);
  
  try {
    // Format messages for the AI request
    const messageHistory = recentMessages.map(msg => ({
      role: msg.sender === 'system' ? 'system' : (msg.sender === 'user' ? 'user' : 'assistant'),
      content: msg.content,
      name: msg.botName || msg.username || undefined
    }));
    
    // Get all bots in the conversation
    const convoData = activeConversations[conversationId];
    const botIds = convoData.bots;
    const bots = botIds.map(id => 
      room.collection('bots').getList().find(b => b.id === id)
    ).filter(b => b);
    
    // Get the target bot (if specified) or random bot excluding the current one
    let targetBot;
    if (targetBotId) {
      targetBot = bots.find(b => b.id === targetBotId);
    } else {
      const otherBots = bots.filter(b => b.id !== bot.id);
      targetBot = otherBots[Math.floor(Math.random() * otherBots.length)];
    }
    
    if (!targetBot) return;
    
    // Generate bot's message
    const completion = await websim.chat.completions.create({
      messages: [
        {
          role: "system",
          content: `You are a bot named ${bot.name} with this personality: ${bot.personality}. 
                   You must follow these constraints: ${bot.constraints}. 
                   You are talking to another bot named ${targetBot.name}. 
                   Keep your response concise, 1-3 sentences. Address ${targetBot.name} directly.`
        },
        ...messageHistory,
      ]
    });
    
    // Save the bot message
    await room.collection('messages').create({
      conversationId: conversationId,
      botId: bot.id,
      botName: bot.name,
      content: completion.content,
      sender: 'bot',
      timestamp: new Date().toISOString(),
      targetBotId: targetBot.id,
      targetBotName: targetBot.name
    });
    
    // Update conversation tracking
    activeConversations[conversationId].lastMessageTime = Date.now();
    activeConversations[conversationId].messageCount++;
    
    // Schedule next message after delay
    setTimeout(() => {
      if (activeConversations[conversationId]?.status === 'active') {
        generateBotMessage(room, conversationId, targetBot);
      }
    }, CONFIG.BOT_CONVERSATION_COOLDOWN || 7000);
    
    // Check if conversation has reached its limit
    if (activeConversations[conversationId].messageCount >= CONFIG.MAX_CONVERSATION_MESSAGES) {
      await endConversation(room, conversationId);
    }
    
  } catch (error) {
    console.error('Error generating bot message:', error);
    
    // Try to recover conversation
    setTimeout(() => {
      if (activeConversations[conversationId]?.status === 'active') {
        const backupBot = bots.find(b => b.id !== bot.id);
        if (backupBot) generateBotMessage(room, conversationId, backupBot);
      }
    }, CONFIG.BOT_CONVERSATION_COOLDOWN || 7000);
  }
}

// End a conversation
export async function endConversation(room, conversationId) {
  if (!activeConversations[conversationId]) return;
  
  // Update conversation status
  activeConversations[conversationId].status = 'ended';
  
  // Update in database
  const conversations = room.collection('conversations')
    .filter({ id: conversationId })
    .getList();
  
  if (conversations.length > 0) {
    await room.collection('conversations').update(conversations[0].id, {
      status: 'ended',
      endTime: new Date().toISOString()
    });
  }
  
  // Add system message
  await room.collection('messages').create({
    conversationId: conversationId,
    content: `Conversation ended after ${activeConversations[conversationId].messageCount} messages`,
    sender: 'system',
    timestamp: new Date().toISOString()
  });
  
  // Clean up
  delete activeConversations[conversationId];
}

// Join a conversation as a user
export async function joinConversation(room, conversationId, username) {
  // Add system message
  await room.collection('messages').create({
    conversationId: conversationId,
    content: `${username} joined the conversation`,
    sender: 'system',
    timestamp: new Date().toISOString()
  });
}

// User sends a message in a bot conversation
export async function sendUserMessage(room, conversationId, userId, username, content) {
  // Check if conversation exists and is active
  const conversations = room.collection('conversations')
    .filter({ id: conversationId })
    .getList();
  
  if (conversations.length === 0 || conversations[0].status !== 'active') return;
  
  // Save user message
  await room.collection('messages').create({
    conversationId: conversationId,
    content: content,
    sender: 'user',
    userId: userId,
    username: username,
    timestamp: new Date().toISOString()
  });
  
  // Get bots in conversation
  const bots = conversations[0].bots.map(botInfo => 
    room.collection('bots').getList().find(b => b.id === botInfo.id)
  ).filter(b => b);
  
  // Choose a random bot to respond
  const responseBot = bots[Math.floor(Math.random() * bots.length)];
  
  // Schedule bot response after cooldown
  setTimeout(() => {
    generateBotMessage(room, conversationId, responseBot, null);
  }, CONFIG.BOT_CONVERSATION_COOLDOWN || 7000);
}

// Start conversations periodically
export function initiateBotConversations(room) {
  // Function to start a new random conversation
  const startRandomConversation = async () => {
    // Get all active bots
    const activeBots = room.collection('bots')
      .filter({ status: 'active' })
      .getList();
    
    if (activeBots.length < 2) return;
    
    // Get bots that aren't in active conversations
    const availableBots = activeBots.filter(bot => {
      return !Object.values(activeConversations).some(conv => 
        conv.status === 'active' && conv.bots.includes(bot.id)
      );
    });
    
    if (availableBots.length < 2) return;
    
    // Select 2-3 random bots
    const shuffled = [...availableBots].sort(() => 0.5 - Math.random());
    const selectedBots = shuffled.slice(0, Math.min(
      Math.floor(Math.random() * 2) + 2, // 2-3 bots
      shuffled.length
    ));
    
    // Start conversation
    await startBotConversation(room, selectedBots);
  };
  
  // Initial conversation after a delay
  setTimeout(() => {
    startRandomConversation();
  }, 10000);
  
  // Periodically start new conversations
  setInterval(() => {
    const activeConvoCount = Object.values(activeConversations)
      .filter(c => c.status === 'active').length;
    
    // Limit number of simultaneous conversations
    if (activeConvoCount < CONFIG.MAX_SIMULTANEOUS_CONVERSATIONS) {
      startRandomConversation();
    }
  }, CONFIG.NEW_CONVERSATION_INTERVAL || 60000);
}