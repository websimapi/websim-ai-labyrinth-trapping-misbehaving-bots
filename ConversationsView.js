import React, { useState } from 'react';
import { ConversationView } from './ConversationView.js';
import { startBotConversation } from './botConversation.js';

export function ConversationsView({ room }) {
  const [selectedConversation, setSelectedConversation] = useState(null);
  
  // Get all conversations from the database
  const conversations = React.useSyncExternalStore(
    room.collection('conversations').subscribe,
    room.collection('conversations').getList
  );
  
  // Get all bots for starting new conversations
  const bots = React.useSyncExternalStore(
    room.collection('bots').filter({ status: 'active' }).subscribe,
    room.collection('bots').filter({ status: 'active' }).getList
  );
  
  // Sort by start time (newest first)
  const sortedConversations = [...conversations].sort((a, b) => 
    new Date(b.startTime) - new Date(a.startTime)
  );
  
  // Start a new conversation with random bots
  const handleStartConversation = async () => {
    if (bots.length < 2) return;
    
    // Select 2-3 random bots
    const shuffled = [...bots].sort(() => 0.5 - Math.random());
    const selectedBots = shuffled.slice(0, Math.min(
      Math.floor(Math.random() * 2) + 2, // 2-3 bots
      shuffled.length
    ));
    
    // Start conversation
    const conversationId = await startBotConversation(room, selectedBots);
    
    // Select the new conversation
    if (conversationId) {
      const newConvo = room.collection('conversations')
        .filter({ id: conversationId })
        .getList()[0];
        
      if (newConvo) {
        setSelectedConversation(newConvo);
      }
    }
  };
  
  return (
    <div className="conversations-container">
      {!selectedConversation ? (
        <>
          <div className="conversations-header flex space-between">
            <h2>Bot Conversations</h2>
            <button 
              className="btn" 
              onClick={handleStartConversation}
              disabled={bots.length < 2}
            >
              Start New Conversation
            </button>
          </div>
          
          <div className="conversations-list">
            {sortedConversations.length === 0 ? (
              <div className="message system">
                No conversations available. Start one!
              </div>
            ) : (
              sortedConversations.map(convo => (
                <div 
                  key={convo.id} 
                  className={`conversation-item ${convo.status}`}
                  onClick={() => setSelectedConversation(convo)}
                >
                  <div className="flex space-between">
                    <div>
                      <strong>Conversation</strong>
                      <span className={`status-pill ${convo.status}`}>
                        {convo.status}
                      </span>
                    </div>
                    <div className="text-xs opacity-50">
                      {new Date(convo.startTime).toLocaleString()}
                    </div>
                  </div>
                  <div className="bot-participants">
                    {convo.bots.map(bot => (
                      <span key={bot.id} className="bot-participant">
                        {bot.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          <div className="conversations-header flex space-between">
            <h2>Bot Conversation</h2>
            <button 
              className="btn btn-secondary" 
              onClick={() => setSelectedConversation(null)}
            >
              Back to List
            </button>
          </div>
          
          <ConversationView 
            room={room} 
            conversation={selectedConversation} 
          />
        </>
      )}
    </div>
  );
}