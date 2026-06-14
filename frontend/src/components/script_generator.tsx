import React, { useEffect, useState, useRef } from "react";

const theme = '#DFA23E';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ScriptGeneratorProps {
  onApprove?: () => void;
}

function Script_generator({ onApprove }: ScriptGeneratorProps = {}) {
  const [messages, setMessages] = useState<Message[]>(() => {
    const savedScript = localStorage.getItem('approvedScript');
    return savedScript ? [{ role: 'assistant', content: savedScript }] : [];
  });
  const [input, setInput] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [approvedScript, setApprovedScript] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Save approved script to localStorage whenever it changes
  useEffect(() => {
    if (approvedScript) {
      localStorage.setItem('approvedScript', approvedScript);
    }
  }, [approvedScript]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const wsUrl = `ws://localhost:8000/ws/generate-script`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log(`Connected to WebSocket: ${wsUrl}`);
    };

    ws.onmessage = (event) => {
      const data = event.data;
      console.log('Received WebSocket message:', data);

      // Backend sends [TURN_END] to signify it has finished streaming
      if (data === '[TURN_END]') {
        setIsGenerating(false);
        return;
      }

      // Regular text message (for chat)
      setMessages((prev) => {
        const newMessages = [...prev];
        // If there are no messages, or the last message was from the user, create a new assistant message
        if (newMessages.length === 0 || newMessages[newMessages.length - 1].role === 'user') {
          newMessages.push({ role: 'assistant', content: data });
        } else {
          // Otherwise, we are currently streaming the assistant's response, so append to it
          newMessages[newMessages.length - 1].content += data;
        }
        return newMessages;
      });
    };

    ws.onclose = () => {
      setIsConnected(false);
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    return () => {
      ws.close();
    };
  }, []);

  const sendMessage = () => {
    if (!input.trim() || !wsRef.current || isGenerating) return;

    const userMsg = input.trim();
    setMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    wsRef.current.send(userMsg);
    setInput('');
    setIsGenerating(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); // Prevents adding a new line when sending
      sendMessage();
    }
  };

  const handleApproveScript = () => {
    // Get the last assistant message as the approved script
    const lastAssistantMessage = [...messages].reverse().find(msg => msg.role === 'assistant');
    if (lastAssistantMessage) {
      setApprovedScript(lastAssistantMessage.content);
      
      // Close the WebSocket connection since we are done with the script generation phase
      wsRef.current?.close();
      
      // Trigger prop function to switch tabs in parent component
      if (onApprove) onApprove();
    }
  };

  const loadTestScript = () => {
    const testScript = `--- START SCRIPT ---
      **Clip 1: Yudhisthira's Regret**
      - **Visual Action:** A lavish throne room in Hastinapura, with Yudhisthira sitting on the throne, looking somber and unhappy. The room is dimly lit, with only a few candles lit. A subtle background music plays, with a hint of sadness and regret.
      - **Voiceover/Audio:** Yudhisthira's voice, with a tone of sorrow and remorse. He looks down at his hands, and his eyes well up with tears.
      "I, Yudhisthira, have committed atrocities beyond my wildest imagination."
      - **Timeline:** 0:00 to 0:03

      **Clip 2: Pandavas' Concern**
      - **Visual Action:** The Pandavas and Krishna rush to Yudhisthira's side, trying to comfort him. They speak in hushed tones, with expressions of concern and empathy.
      - **Voiceover/Audio:** Krishna's voice, with a tone of gentle persuasion. He looks at Yudhisthira with kindness and compassion.
      "Yudhisthira, my friend, let us not dwell on the past. Seek solace in the wisdom of Bhishma. He will guide you towards the path of dharma."
      - **Timeline:** 0:03 to 0:05
      --- END SCRIPT ---`;
    
    setApprovedScript(testScript);
    
    // Populate the messages list so the user can visibly see the loaded script
    setMessages([{ role: 'assistant', content: testScript }]);
  };

  return (
    <div className="w-full flex-1 flex flex-row gap-[5%] h-[90vh]">
      <div className="w-[30%] flex flex-col h-[90vh]">
        <div className="flex items-start gap-3 mb-4">
          <h2 className="text-2xl font-bold" style={{ color: theme }}>Script Generator</h2>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold ${
            isConnected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
          }`}>
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            {isConnected ? 'Connected' : 'Disconnected'}
          </div>
          <button
            onClick={loadTestScript}
            className="px-3 py-1.5 text-xs font-semibold bg-purple-100 text-purple-800 rounded-lg hover:bg-purple-200 transition-colors whitespace-nowrap"
            title="Load test script into local storage"
          >
            🧪 Load Test Script
          </button>
        </div>

        {/* Input Area */}
        <div className="flex flex-col gap-3 flex-1 pb-4">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isGenerating}
            placeholder={isGenerating ? "Agent is typing..." : "Type your message here... (Shift+Enter for new line)"}
            className="w-full flex-1 px-4 py-3 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[#DFA23E] focus:border-transparent resize-none disabled:bg-gray-800 disabled:cursor-not-allowed"
          />
          <button
            onClick={sendMessage}
            disabled={!isConnected || isGenerating || !input.trim()}
            className="w-full py-3 px-6 bg-[#DFA23E] hover:bg-[#c28c35] disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-gray-900 font-semibold rounded-lg shadow-md transition-colors"
          >
            {isGenerating ? 'Generating...' : 'Send Message'}
          </button>
        </div>
      </div>

      {/* Right Section: 65% */}
      <div className="w-[65%] flex flex-col h-[90vh] overflow-y-auto pb-4">
        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto bg-gray-700 rounded-lg shadow-sm border border-gray-600 p-6 mb-4 min-h-[400px]">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-gray-400">
              <div className="text-center">
                <p className="text-lg mb-2">👋 Start a conversation</p>
                <p className="text-sm">Describe the video script you'd like to generate</p>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex mb-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-lg px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-200'
                  }`}>
                    <div className={`text-xs font-semibold mb-1 ${
                      msg.role === 'user' ? 'text-blue-200' : 'text-gray-400'
                    }`}>
                      {msg.role === 'user' ? 'You' : 'Agent'}
                    </div>
                    <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Approve Button */}
        <div>
          <button
            onClick={handleApproveScript}
            disabled={isGenerating}
            className="w-full py-3 px-6 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-md transition-colors flex items-center justify-center gap-2"
          >
            <span>✓</span>
            <span>Approve Script & Continue to Images</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default Script_generator