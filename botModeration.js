import { CONFIG } from './config.js';
import { detectMisbehavior } from './labyrinth.js';

// Listen to conversations between bots and detect misbehavior
export async function monitorBotConversations(room) {
  // Get all bots
  const bots = room.collection('bots').getList();
  
  // Set up listeners for new messages
  room.collection('messages').subscribe(async (messages) => {
    // Group recent messages by botId
    const messagesByBot = {};
    
    messages.forEach(msg => {
      if (!messagesByBot[msg.botId]) {
        messagesByBot[msg.botId] = [];
      }
      messagesByBot[msg.botId].push(msg);
    });
    
    // For each bot, analyze its recent messages
    for (const botId in messagesByBot) {
      const bot = bots.find(b => b.id === botId);
      if (!bot || bot.status !== 'active') continue;
      
      const botMessages = messagesByBot[botId].sort((a, b) => 
        new Date(a.timestamp) - new Date(b.timestamp)
      ).slice(-10); // Only analyze the last 10 messages
      
      // Skip if there are not enough messages for analysis
      if (botMessages.length < 3) continue;
      
      // Detect if the bot is misbehaving
      const { isMisbehaving, reasoning } = await detectMisbehavior(bot, botMessages);
      
      if (isMisbehaving) {
        // Create a bot vote against the misbehaving bot
        await createBotFlagVote(room, bot, reasoning);
      }
    }
  });
}

// Create a flag vote from a bot
export async function createBotFlagVote(room, targetBot, reason) {
  // Get active bots (excluding the target bot)
  const activeBots = room.collection('bots')
    .filter({ status: 'active' })
    .getList()
    .filter(bot => bot.id !== targetBot.id);
  
  if (activeBots.length === 0) return;
  
  // Randomly select a bot to cast the vote
  const votingBot = activeBots[Math.floor(Math.random() * activeBots.length)];
  
  // Check if this bot has already voted
  const existingVote = room.collection('flagVotes')
    .filter({ botId: targetBot.id, voterId: votingBot.id })
    .getList();
  
  if (existingVote.length > 0) return;
  
  // Create a vote from this bot
  await room.collection('flagVotes').create({
    botId: targetBot.id,
    voterId: votingBot.id,
    voterType: 'bot',
    voterName: votingBot.name,
    reason: reason,
    timestamp: new Date().toISOString()
  });
  
  // Check if threshold is reached
  const allVotes = room.collection('flagVotes')
    .filter({ botId: targetBot.id })
    .getList();
  
  if (allVotes.length >= CONFIG.DETECTION_THRESHOLD) {
    // Mark bot as misbehaving
    await room.collection('bots').update(targetBot.id, {
      status: 'misbehaving',
      flags: allVotes.length,
      misbehaviorDescription: reason
    });
    
    // Add system message about detection
    await room.collection('messages').create({
      botId: targetBot.id,
      content: `${targetBot.name} has been flagged as misbehaving by multiple bots. Reason: ${reason}`,
      sender: 'system',
      timestamp: new Date().toISOString()
    });
  }
}