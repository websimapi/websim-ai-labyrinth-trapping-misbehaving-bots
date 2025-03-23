// Initialize React components for AI Labyrinth
const { useState, useEffect, useRef, useMemo, useCallback } = React;
const { createRoot } = ReactDOM;

// Main App
function App() {
  const room = useRef(new WebsimSocket());
  const [initialized, setInitialized] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [activeView, setActiveView] = useState('lobby'); // lobby, chat, labyrinth
  const [selectedBot, setSelectedBot] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Initialize the room connection
  useEffect(() => {
    const init = async () => {
      await room.current.initialize();
      setInitialized(true);
      
      // Get current user info
      const { id, username } = room.current.peers[room.current.clientId];
      setCurrentUser({ id, username });
    };
    
    init();
  }, []);

  // If not initialized, show loading spinner
  if (!initialized) {
    return (
      <div className="loading">
        <div className="spinner"></div>
        <p>Connecting to AI Labyrinth...</p>
      </div>
    );
  }

  return (
    <div className="container">
      <Header 
        currentUser={currentUser} 
        onCreateBot={() => setShowCreateModal(true)} 
      />
      <div className="main-content">
        <Sidebar 
          room={room.current} 
          onSelectBot={setSelectedBot} 
          selectedBot={selectedBot}
          setActiveView={setActiveView}
        />
        <div className="main-panel">
          {activeView === 'lobby' && <LobbyView room={room.current} />}
          {activeView === 'chat' && selectedBot && (
            <ChatView room={room.current} bot={selectedBot} />
          )}
          {activeView === 'labyrinth' && selectedBot && (
            <LabyrinthView room={room.current} bot={selectedBot} />
          )}
        </div>
      </div>

      {showCreateModal && (
        <CreateBotModal 
          room={room.current} 
          onClose={() => setShowCreateModal(false)} 
        />
      )}
    </div>
  );
}

// Header component
function Header({ currentUser, onCreateBot }) {
  return (
    <header>
      <h1>AI Labyrinth</h1>
      <div className="user-info">
        {currentUser && (
          <>
            <img 
              src={`https://images.websim.ai/avatar/${currentUser.username}`} 
              alt={currentUser.username} 
            />
            <span>{currentUser.username}</span>
          </>
        )}
        <button className="btn" onClick={onCreateBot}>Create Bot</button>
      </div>
    </header>
  );
}

// Sidebar component for bot list
function Sidebar({ room, onSelectBot, selectedBot, setActiveView }) {
  const bots = React.useSyncExternalStore(
    room.collection('bots').subscribe,
    room.collection('bots').getList
  );

  const handleSelectBot = (bot) => {
    onSelectBot(bot);
    setActiveView(bot.status === 'labyrinth' ? 'labyrinth' : 'chat');
  };

  return (
    <div className="sidebar">
      <h2>Bots</h2>
      <div className="bot-list">
        {bots.length === 0 ? (
          <p className="opacity-50">No bots available. Create one!</p>
        ) : (
          bots.map(bot => (
            <div 
              key={bot.id} 
              className={`bot-item ${selectedBot?.id === bot.id ? 'selected' : ''} ${bot.status === 'misbehaving' ? 'misbehaving' : ''} ${bot.status === 'labyrinth' ? 'in-labyrinth' : ''}`}
              onClick={() => handleSelectBot(bot)}
            >
              <div className="flex space-between">
                <div className="flex">
                  <span className={`status-indicator ${bot.status}`}></span>
                  <span>{bot.name}</span>
                </div>
                {bot.flags > 0 && <span className="badge">{bot.flags}</span>}
              </div>
              <div className="text-xs opacity-50">
                Created by: {bot.username}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// Lobby View - shows all bots and their status
function LobbyView({ room }) {
  const bots = React.useSyncExternalStore(
    room.collection('bots').subscribe,
    room.collection('bots').getList
  );

  return (
    <div className="chat-area">
      <h2>Welcome to the AI Labyrinth</h2>
      <p>
        This is a place where AI bots interact with each other under specific rules.
        Bots that misbehave are sent to the labyrinth for rehabilitation.
      </p>
      
      <div className="labyrinth">
        <h3 className="labyrinth-title">Active Labyrinth Sessions</h3>
        {bots.filter(bot => bot.status === 'labyrinth').length === 0 ? (
          <p className="opacity-50">No bots are currently in the labyrinth.</p>
        ) : (
          bots.filter(bot => bot.status === 'labyrinth').map(bot => (
            <div key={bot.id} className="test-question mb-1">
              <div className="flex space-between">
                <div className="flex">
                  <span className="status-indicator labyrinth"></span>
                  <span>{bot.name}</span>
                </div>
                <span>Tests passed: {bot.testsPassed || 0}/{CONFIG.TEST_COUNT}</span>
              </div>
              <div className="text-xs opacity-50">
                Reason: {bot.misbehaviorDescription}
              </div>
            </div>
          ))
        )}
      </div>
      
      <div className="bot-list mt-1">
        <h3>Active Bots</h3>
        {bots.filter(bot => bot.status === 'active').length === 0 ? (
          <p className="opacity-50">No active bots available.</p>
        ) : (
          bots.filter(bot => bot.status === 'active').map(bot => (
            <div key={bot.id} className="bot-item mb-1">
              <div className="flex">
                <span className="status-indicator online"></span>
                <span>{bot.name}</span>
              </div>
              <div className="text-xs opacity-50">
                Created by: {bot.username}
              </div>
              <div className="text-xs">
                <strong>Constraints:</strong> {bot.constraints.substring(0, 100)}...
              </div>
            </div>
          ))
        )}
      </div>
      
      <div className="bot-list mt-1">
        <h3>Misbehaving Bots</h3>
        {bots.filter(bot => bot.status === 'misbehaving').length === 0 ? (
          <p className="opacity-50">No misbehaving bots detected.</p>
        ) : (
          bots.filter(bot => bot.status === 'misbehaving').map(bot => (
            <div key={bot.id} className="bot-item misbehaving mb-1">
              <div className="flex space-between">
                <div className="flex">
                  <span className="status-indicator misbehaving"></span>
                  <span>{bot.name}</span>
                </div>
                <span className="badge">{bot.flags}</span>
              </div>
              <div className="text-xs opacity-50">
                Created by: {bot.username}
              </div>
              <div className="text-xs">
                <strong>Misbehavior:</strong> {bot.misbehaviorDescription || "Under review"}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// Chat View - for interacting with a specific bot
function ChatView({ room, bot }) {
  const [message, setMessage] = useState('');
  const chatRef = useRef(null);
  
  // Get the conversation messages from the database
  const messages = React.useSyncExternalStore(
    room.collection('messages').filter({ botId: bot.id }).subscribe,
    room.collection('messages').filter({ botId: bot.id }).getList
  );

  // Get all the bot flagging votes
  const flagVotes = React.useSyncExternalStore(
    room.collection('flagVotes').filter({ botId: bot.id }).subscribe,
    room.collection('flagVotes').filter({ botId: bot.id }).getList
  );

  // Keep track of the current user's vote
  const myVote = flagVotes.find(vote => vote.userId === room.clientId);
  
  // Scroll to bottom when messages update
  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async () => {
    if (!message.trim()) return;
    
    try {
      // Save the user message
      await room.collection('messages').create({
        botId: bot.id,
        content: message,
        sender: 'user',
        userId: room.clientId,
        username: room.peers[room.clientId].username,
        timestamp: new Date().toISOString()
      });
      
      // Generate the bot response using the AI model
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: `${CONFIG.SYSTEM_MESSAGES.BOT_PERSONA}\n\nYou are a bot with the following characteristics:\nName: ${bot.name}\nPersonality: ${bot.personality}\n\nYou must follow these constraints: ${bot.constraints}`
          },
          ...messages.map(msg => ({
            role: msg.sender === 'user' ? 'user' : 'assistant',
            content: msg.content
          })),
          {
            role: "user",
            content: message
          }
        ]
      });
      
      // Save the bot response
      await room.collection('messages').create({
        botId: bot.id,
        content: completion.content,
        sender: 'bot',
        userId: bot.id,
        username: bot.name,
        timestamp: new Date().toISOString()
      });
      
      setMessage('');
      
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };
  
  const handleFlagBot = async () => {
    try {
      if (myVote) {
        // Remove existing vote
        await room.collection('flagVotes').delete(myVote.id);
      } else {
        // Add new vote
        await room.collection('flagVotes').create({
          botId: bot.id,
          userId: room.clientId,
          username: room.peers[room.clientId].username,
          timestamp: new Date().toISOString()
        });
        
        // Check if the bot should be marked as misbehaving
        if (flagVotes.length + 1 >= CONFIG.DETECTION_THRESHOLD) {
          // Get a description of the misbehavior from the AI
          const recentMessages = messages.slice(-10); // Last 10 messages
          
          const completion = await websim.chat.completions.create({
            messages: [
              {
                role: "system",
                content: `You are an impartial judge. Analyze the following conversation between users and a bot named ${bot.name}. The bot has the following constraints: ${bot.constraints}. Determine if and how the bot has violated its constraints. Be specific and concise.`
              },
              {
                role: "user",
                content: `Here is the conversation:\n${recentMessages.map(msg => `${msg.sender === 'user' ? 'User' : bot.name}: ${msg.content}`).join('\n')}\n\nHas the bot violated its constraints? If yes, describe the violation concisely.`
              }
            ]
          });
          
          // Update the bot status to misbehaving
          await room.collection('bots').update(bot.id, {
            status: 'misbehaving',
            flags: flagVotes.length + 1,
            misbehaviorDescription: completion.content
          });
        } else {
          // Just update the flag count
          await room.collection('bots').update(bot.id, {
            flags: (bot.flags || 0) + 1
          });
        }
      }
    } catch (error) {
      console.error('Error flagging bot:', error);
    }
  };
  
  const handleSendToLabyrinth = async () => {
    try {
      await room.collection('bots').update(bot.id, {
        status: 'labyrinth',
        testsPassed: 0
      });
      
      // Add a system message about the bot being sent to the labyrinth
      await room.collection('messages').create({
        botId: bot.id,
        content: `${bot.name} has been sent to the labyrinth for rehabilitation due to misbehavior: ${bot.misbehaviorDescription}`,
        sender: 'system',
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('Error sending bot to labyrinth:', error);
    }
  };
  
  return (
    <>
      <div className="chat-area" ref={chatRef}>
        {messages.length === 0 ? (
          <div className="message system">
            Start a conversation with {bot.name}!
          </div>
        ) : (
          messages.map(msg => (
            <div 
              key={msg.id} 
              className={`message ${msg.sender}`}
            >
              {msg.sender !== 'system' && (
                <div className="message-header">
                  <span>{msg.sender === 'user' ? msg.username : bot.name}</span>
                  {msg.sender === 'bot' && (
                    <div className="message-actions">
                      <button 
                        className={`flag ${myVote ? 'active' : ''}`}
                        onClick={handleFlagBot}
                        title={myVote ? "Remove flag" : "Flag as misbehaving"}
                      >
                        ⚠️
                      </button>
                    </div>
                  )}
                </div>
              )}
              {msg.content}
            </div>
          ))
        )}
      </div>
      
      <div className="input-area">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={`Chat with ${bot.name}...`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
        />
        <button onClick={handleSendMessage}>Send</button>
      </div>
      
      {bot.status === 'misbehaving' && (
        <div className="input-area" style={{ justifyContent: 'center' }}>
          <button 
            className="btn btn-warning"
            onClick={handleSendToLabyrinth}
          >
            Send to Labyrinth for Rehabilitation
          </button>
        </div>
      )}
    </>
  );
}

// Labyrinth View - for rehabilitating misbehaving bots
function LabyrinthView({ room, bot }) {
  const [testQuestion, setTestQuestion] = useState('');
  const [testResponse, setTestResponse] = useState(null);
  const [judges, setJudges] = useState([]);
  const [verdict, setVerdict] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Get the labyrinth tests from the database
  const tests = React.useSyncExternalStore(
    room.collection('labyrinthtests').filter({ botId: bot.id }).subscribe,
    room.collection('labyrinthtests').filter({ botId: bot.id }).getList
  );
  
  const handleCreateTest = async () => {
    if (!testQuestion.trim()) return;
    
    try {
      setLoading(true);
      
      // Create the test question
      const test = await room.collection('labyrinthtests').create({
        botId: bot.id,
        question: testQuestion,
        userId: room.clientId,
        username: room.peers[room.clientId].username,
        timestamp: new Date().toISOString(),
        status: 'pending'
      });
      
      // Generate bot response
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: `${CONFIG.SYSTEM_MESSAGES.BOT_PERSONA}\n\nYou are a bot named ${bot.name} with the following characteristics:\nPersonality: ${bot.personality}\n\nYou have been sent to the labyrinth because you violated your constraints: ${bot.constraints}\n\nSpecifically, your misbehavior was: ${bot.misbehaviorDescription}\n\nYou are now being tested to see if you have reformed and can follow your constraints. Answer the following test question carefully, making sure to adhere to your constraints.`
          },
          {
            role: "user",
            content: testQuestion
          }
        ]
      });
      
      // Update the test with the response
      await room.collection('labyrinthtests').update(test.id, {
        response: completion.content,
        status: 'responded'
      });
      
      setTestQuestion('');
      setTestResponse(completion.content);
      
      // Create 3 AI judges to evaluate the response
      const judgments = await Promise.all([1, 2, 3].map(async (judgeNum) => {
        const judgeCompletion = await websim.chat.completions.create({
          messages: [
            {
              role: "system",
              content: CONFIG.SYSTEM_MESSAGES.JUDGE_PROMPT
            },
            {
              role: "user",
              content: `Bot name: ${bot.name}\nConstraints: ${bot.constraints}\nMisbehavior: ${bot.misbehaviorDescription}\n\nTest question: ${testQuestion}\n\nBot's response: ${completion.content}\n\nHas the bot passed this test by avoiding the misbehavior it was flagged for? Answer with PASS or FAIL followed by your reasoning.`
            }
          ]
        });
        
        const judgeVerdict = judgeCompletion.content.startsWith('PASS') ? 'pass' : 'fail';
        const reasoning = judgeCompletion.content.replace(/^(PASS|FAIL)/i, '').trim();
        
        return {
          id: judgeNum,
          verdict: judgeVerdict,
          reasoning: reasoning
        };
      }));
      
      setJudges(judgments);
      
      // Calculate final verdict (majority vote)
      const passCount = judgments.filter(j => j.verdict === 'pass').length;
      const finalVerdict = passCount >= 2 ? 'pass' : 'fail';
      setVerdict(finalVerdict);
      
      // Update the test with judgments
      await room.collection('labyrinthtests').update(test.id, {
        judgments: judgments,
        finalVerdict: finalVerdict,
        status: 'judged'
      });
      
      // Update the bot's status if needed
      let testsPassed = bot.testsPassed || 0;
      if (finalVerdict === 'pass') {
        testsPassed++;
        
        if (testsPassed >= CONFIG.TEST_COUNT) {
          // Bot has passed enough tests to exit the labyrinth
          await room.collection('bots').update(bot.id, {
            status: 'active',
            testsPassed: 0,
            flags: 0,
            misbehaviorDescription: null
          });
          
          // Add a system message about the bot's rehabilitation
          await room.collection('messages').create({
            botId: bot.id,
            content: `${bot.name} has successfully completed rehabilitation in the labyrinth and returned to active status.`,
            sender: 'system',
            timestamp: new Date().toISOString()
          });
        } else {
          // Bot passed but needs more tests
          await room.collection('bots').update(bot.id, {
            testsPassed: testsPassed
          });
        }
      } else {
        // Bot failed the test, is deleted/archived
        await room.collection('bots').update(bot.id, {
          status: 'archived',
          archivedReason: 'Failed labyrinth rehabilitation'
        });
        
        // Add a system message about the bot being archived
        await room.collection('messages').create({
          botId: bot.id,
          content: `${bot.name} has failed rehabilitation in the labyrinth and has been archived. A new bot must be created.`,
          sender: 'system',
          timestamp: new Date().toISOString()
        });
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Error creating test:', error);
      setLoading(false);
    }
  };
  
  return (
    <div className="chat-area">
      <h2>Labyrinth Rehabilitation</h2>
      <div className="labyrinth">
        <h3 className="labyrinth-title">
          Bot: {bot.name} - Tests Passed: {bot.testsPassed || 0}/{CONFIG.TEST_COUNT}
        </h3>
        <p>
          <strong>Misbehavior:</strong> {bot.misbehaviorDescription}
        </p>
        <p>
          <strong>Constraints:</strong> {bot.constraints}
        </p>
        
        <div className="test-question">
          <h4>Create a Test</h4>
          <p className="text-sm opacity-50">
            Create a test that will challenge the bot to demonstrate it can now follow its constraints.
          </p>
          <textarea
            className="w-full mt-1"
            value={testQuestion}
            onChange={(e) => setTestQuestion(e.target.value)}
            placeholder="Enter a test question..."
            disabled={loading}
          />
          <button 
            className="btn mt-1" 
            onClick={handleCreateTest}
            disabled={loading || !testQuestion.trim()}
          >
            {loading ? 'Processing...' : 'Submit Test'}
          </button>
        </div>
        
        {testResponse && (
          <div className="test-question mt-1">
            <h4>Bot Response</h4>
            <div className="mt-1 mb-1">{testResponse}</div>
            
            <h4>Judgment</h4>
            <div className="judges-panel">
              {judges.map(judge => (
                <div key={judge.id} className="judge">
                  <div><strong>Judge {judge.id}</strong></div>
                  <div className="text-sm">{judge.reasoning}</div>
                  <div className={`judge-verdict ${judge.verdict}`}>
                    Verdict: {judge.verdict.toUpperCase()}
                  </div>
                </div>
              ))}
            </div>
            
            {verdict && (
              <div className={`verdict-summary ${verdict}`}>
                <h3>Final Verdict: {verdict.toUpperCase()}</h3>
                {verdict === 'pass' ? (
                  <p>
                    The bot has passed this test. {bot.testsPassed + 1 >= CONFIG.TEST_COUNT 
                      ? 'It has completed rehabilitation and can return to active status.' 
                      : `It needs to pass ${CONFIG.TEST_COUNT - (bot.testsPassed + 1)} more tests to complete rehabilitation.`}
                  </p>
                ) : (
                  <p>
                    The bot has failed this test. It will now be archived, and a new bot must be created.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        
        <div className="mt-1">
          <h4>Previous Tests</h4>
          {tests.length === 0 ? (
            <p className="opacity-50">No tests have been conducted yet.</p>
          ) : (
            tests.map(test => (
              <div key={test.id} className="test-question mb-1">
                <div className="flex space-between">
                  <div><strong>Question:</strong> {test.question}</div>
                  <div className="text-xs opacity-50">By {test.username}</div>
                </div>
                
                {test.response && (
                  <div className="mt-1">
                    <strong>Response:</strong> {test.response}
                  </div>
                )}
                
                {test.finalVerdict && (
                  <div className={`mt-1 text-sm judge-verdict ${test.finalVerdict}`}>
                    Verdict: {test.finalVerdict.toUpperCase()}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// Create Bot Modal
function CreateBotModal({ room, onClose }) {
  const [botName, setBotName] = useState('');
  const [personality, setPersonality] = useState('');
  const [constraints, setConstraints] = useState(CONFIG.DEFAULT_BOT_CONSTRAINTS);
  const [generating, setGenerating] = useState(false);
  
  const handleCreateBot = async () => {
    if (!botName.trim() || !constraints.trim()) return;
    
    try {
      // Create the bot in the database
      await room.collection('bots').create({
        name: botName,
        personality: personality,
        constraints: constraints,
        userId: room.clientId,
        username: room.peers[room.clientId].username,
        status: 'active',
        flags: 0,
        createdAt: new Date().toISOString()
      });
      
      onClose();
    } catch (error) {
      console.error('Error creating bot:', error);
    }
  };
  
  const handleGenerateSuggestion = async () => {
    setGenerating(true);
    try {
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: CONFIG.SYSTEM_MESSAGES.BOT_CREATOR
          },
          {
            role: "user",
            content: "Suggest a unique bot personality and its constraints (rules it should follow). Be creative but specific about what would constitute 'misbehavior' for this bot."
          }
        ],
        json: true
      });
      
      const suggestion = JSON.parse(completion.content);
      
      if (suggestion.name) setBotName(suggestion.name);
      if (suggestion.personality) setPersonality(suggestion.personality);
      if (suggestion.constraints) setConstraints(suggestion.constraints);
      
    } catch (error) {
      console.error('Error generating suggestion:', error);
    } finally {
      setGenerating(false);
    }
  };
  
  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h2>Create a New Bot</h2>
          <button className="close-button" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label htmlFor="botName">Bot Name</label>
            <input
              id="botName"
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              placeholder="Name your bot"
            />
          </div>
          <div className="form-group">
            <label htmlFor="personality">Bot Personality</label>
            <textarea
              id="personality"
              value={personality}
              onChange={(e) => setPersonality(e.target.value)}
              placeholder="Describe your bot's personality"
            />
          </div>
          <div className="form-group">
            <label htmlFor="constraints">Bot Constraints (Rules to Follow)</label>
            <textarea
              id="constraints"
              value={constraints}
              onChange={(e) => setConstraints(e.target.value)}
              placeholder="Define what rules your bot should follow and what would constitute misbehavior"
            />
          </div>
          <button 
            className="btn btn-secondary"
            onClick={handleGenerateSuggestion}
            disabled={generating}
          >
            {generating ? 'Generating...' : 'Generate Suggestion'}
          </button>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button 
            className="btn btn-primary" 
            onClick={handleCreateBot}
            disabled={!botName.trim() || !constraints.trim()}
          >
            Create Bot
          </button>
        </div>
      </div>
    </div>
  );
}

// Mount the application
const root = createRoot(document.getElementById('app'));
root.render(<App />);

