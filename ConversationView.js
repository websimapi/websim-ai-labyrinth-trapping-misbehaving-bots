import React, { useState, useEffect, useRef } from 'react';
import { sendUserMessage, joinConversation } from './botConversation.js';

export function ConversationView({ room, conversation }) {
  const [message, setMessage] = useState('');
  const [hasJoined, setHasJoined] = useState(false);
  const chatRef = useRef(null);
  
  // Get the conversation messages from the database
  const messages = React.useSyncExternalStore(
    room.collection('messages').filter({ conversationId: conversation.id }).subscribe,
    room.collection('messages').filter({ conversationId: conversation.id }).getList
  );
  
  // Sort messages by timestamp
  const sortedMessages = [...messages].sort((a, b) => 
    new Date(a.timestamp) - new Date(b.timestamp)
  );
  
  // Join the conversation if not already joined
  useEffect(() => {
    if (!hasJoined) {
      const username = room.peers[room.clientId].username;
      joinConversation(room, conversation.id, username);
      setHasJoined(true);
    }
  }, [conversation.id, hasJoined, room]);
  
  // Scroll to bottom when messages update
  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [sortedMessages]);
  
  const handleSendMessage = async () => {
    if (!message.trim()) return;
    
    try {
      // Send user message
      await sendUserMessage(
        room, 
        conversation.id, 
        room.clientId,
        room.peers[room.clientId].username,
        message
      );
      
      setMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };
  
  return (
    <>
      <div className="chat-area" ref={chatRef}>
        <div className="message system">
          <strong>Bot Conversation</strong>
          <div>
            Bots: {conversation.bots.map(b => b.name).join(', ')}
          </div>
        </div>
        
        {sortedMessages.length === 0 ? (
          <div className="message system">
            Loading conversation...
          </div>
        ) : (
          sortedMessages.map(msg => (
            <div 
              key={msg.id} 
              className={`message ${msg.sender}`}
            >
              {msg.sender !== 'system' && (
                <div className="message-header">
                  <span>{msg.sender === 'user' ? msg.username : msg.botName}</span>
                  {msg.targetBotName && (
                    <span className="text-xs">to {msg.targetBotName}</span>
                  )}
                </div>
              )}
              {msg.content}
            </div>
          ))
        )}
      </div>
      
      {conversation.status === 'active' && (
        <div className="input-area">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Join the conversation..."
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
          />
          <button onClick={handleSendMessage}>Send</button>
        </div>
      )}
      
      {conversation.status !== 'active' && (
        <div className="message system">
          This conversation has ended.
        </div>
      )}
    </>
  );
}