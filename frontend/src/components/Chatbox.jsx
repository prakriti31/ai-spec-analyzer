import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';

export default function Chatbox() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([{ sender: 'ai', text: 'Hello! Ask me anything about the uploaded specifications.' }]);
  const [input, setInput] = useState('');

  const handleSend = () => {
    if (!input.trim()) return;
    setMessages([...messages, { sender: 'user', text: input }]);
    setInput('');
    // TODO: Wire up to FastAPI backend
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {isOpen ? (
        <div className="bg-white w-80 h-96 rounded-lg shadow-xl border border-gray-200 flex flex-col">
          <div className="bg-primary text-secondary p-3 rounded-t-lg flex justify-between items-center">
            <span className="font-medium">AI Assistant</span>
            <button onClick={() => setIsOpen(false)} className="hover:text-accent">&times;</button>
          </div>
          <div className="flex-grow p-4 overflow-y-auto space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`text-sm p-2 rounded-lg ${m.sender === 'user' ? 'bg-gray-100 ml-auto w-3/4' : 'bg-orange-50 w-3/4 border border-orange-100'}`}>
                {m.text}
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-gray-200 flex space-x-2">
            <input 
              type="text" 
              className="flex-grow text-sm border border-gray-300 rounded px-2 py-1 focus:outline-none focus:border-accent"
              placeholder="Ask a question..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            />
            <button onClick={handleSend} className="bg-accent text-white p-1.5 rounded hover:bg-orange-600">
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <button 
          onClick={() => setIsOpen(true)}
          className="bg-accent hover:bg-orange-600 text-white p-4 rounded-full shadow-lg transition-transform hover:scale-105"
        >
          <MessageSquare className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}