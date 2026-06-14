import React, { useState, useEffect, useRef } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ImageJob {
  clip_index: number;
  title: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  image_url?: string;
  start_time: string;
  end_time: string;
  voiceover: string;
  visual_action: string;
  prompt: string;
}

interface VideoJob {
  clip_index: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  video_url?: string;
}


function VideoGen() {
  
  const [activeTab, setActiveTab] = useState<'script' | 'images' | 'video'>('script');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [approvedScript, setApprovedScript] = useState<string | null>(null);

  const [imageJobs, setImageJobs] = useState<ImageJob[]>([]);
  const [videoJobs, setVideoJobs] = useState<VideoJob[]>([]);
  const [imageGenerationStatus, setImageGenerationStatus] = useState<string>('');
  const [videoGenerationStatus, setVideoGenerationStatus] = useState<string>('');
  const [selectedClipIndex, setSelectedClipIndex] = useState<number | null>(null);
  const [editPrompt, setEditPrompt] = useState<string>('');
  const [regeneratingClip, setRegeneratingClip] = useState<number | null>(null);
  const [strength, setStrength] = useState<number>(0.75);
  const [imageLoadErrors, setImageLoadErrors] = useState<Set<number>>(new Set());
  
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Save approved script to localStorage whenever it changes
  useEffect(() => {
    if (approvedScript) {
      localStorage.setItem('approvedScript', approvedScript);
    }
  }, [approvedScript]);

  // DEV: Load test script
  //   **Clip 3: The Story Begins**
  // - **Visual Action:** Bhishma starts narrating the story, with a gentle smile on his face. The camera zooms in on his eyes as he begins to speak.
  // - **Voiceover/Audio:** Bhishma: "Once, a woman traveled to a village, carrying a pot of milk on her head. She wore a cloth to protect it from the sun."
  // - **Timeline:** [0:45] to [1:00]

  // **Clip 4: The Incident**
  // - **Visual Action:** The camera cuts to a scene of the woman walking through a forest, with an eagle swooping down and catching a snake in its talons. The snake splits its venom in fear, and the cloth on the pot is blown away, allowing the venom to fall into the milk.
  // - **Voiceover/Audio:** Bhishma: "As she approached the village, an eagle caught a snake, and the venom dropped into the milk."
  // - **Timeline:** [1:00] to [1:15]

  // **Clip 5: The Brahmin Family**
  // - **Visual Action:** The camera cuts to a scene of the woman selling the milk to a Brahmin family, who are unaware of the incident. The family drinks the milk and falls ill.
  // - **Voiceover/Audio:** Bhishma: "The woman sold the milk to a Brahmin family, who, unaware of the venom, drank it and fell ill."
  // - **Timeline:** [1:15] to [1:25]

  // **Clip 6: The Parrot's Journey**
  // - **Visual Action:** The camera cuts to a scene of a parrot flying across the skies, carrying a message from the Brahmin family to the underworld.
  // - **Voiceover/Audio:** Bhishma: "A parrot, known for its good karma, flew to the underworld to listen to the discussions of the gods."
  // - **Timeline:** [1:25] to [1:35]

  // **Clip 7: The Debate**
  // - **Visual Action:** The camera cuts to a scene of the gods in the underworld debating who should bear the sin of the Brahmin family's illness.
  // - **Voiceover/Audio:** Bhishma: "The gods debated, 'Should the woman take the sin, or the eagle, or the snake?'"
  // - **Timeline:** [1:35] to [1:45]

  // **Clip 8: The Parrot's Return**
  // - **Visual Action:** The camera cuts to a scene of the parrot flying back to its home, carrying the message from the underworld.
  // - **Voiceover/Audio:** Bhishma: "The parrot, returning home, shared the story of the gods' debate."
  // - **Timeline:** [1:45] to [1:55]

  // **Clip 9: The Rishi's Intervention**
  // - **Visual Action:** The camera cuts to a scene of a Rishi listening to the parrot's story and casually remarking that the sin should be given to the woman.
  // - **Voiceover/Audio:** Bhishma: "A Rishi, overhearing the parrot's tale, casually said, 'Give the sin to the woman.'"
  // - **Timeline:** [1:55] to [2:05]

  // **Clip 10: The Moral**
  // - **Visual Action:** The camera cuts to a scene of the parrot flying back to the underworld, carrying the message from the Rishi.
  // - **Voiceover/Audio:** Bhishma: "The parrot returned, and the gods gave the sin to the Rishi, teaching us a lesson: we should not speak badly about something we don't know for sure."
  // - **Timeline:** [2:05] to [2:15]

  // **Clip 11: Yudishthira's Reflection**
  // - **Visual Action:** The camera cuts back to Yudishthira, who is now sitting in the garden, looking thoughtful.
  // - **Voiceover/Audio:** Yudishthira (voiceover): "I see now that even the gods can be fooled by appearances. Let this lesson guide me on my path."
  // - **Timeline:** [2:15] to [2:30]

  // **Clip 12: Conclusion**
  // - **Visual Action:** The camera pans out to show Yudishthira and Bhishma sitting together, with the garden in the background.
  // - **Voiceover/Audio:** Bhishma: "Remember, Yudishthira, that wisdom comes from experience and understanding. May this story guide you on your journey."
  // - **Timeline:** [2:30] to [2:45]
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

**Clip 3: Yudhisthira's Determination**
- **Visual Action:** Yudhisthira takes a deep breath, and nods in determination. He stands up from the throne, and walks towards the door, with the Pandavas and Krishna following closely behind.
- **Voiceover/Audio:** Yudhisthira's voice, with a tone of resolve. He looks forward, with a sense of purpose.
"I will seek the wisdom of Bhishma. I will find the truth, and I will follow the path of dharma."
- **Timeline:** 0:05 to 0:10

**Clip 4: Bhishma's Introduction**
- **Visual Action:** Bhishma lies on a bed of arrows, with a serene expression on his face. The camera pans across his body, showing the arrows that have pierced him from front to back.
- **Voiceover/Audio:** Bhishma's voice, with a tone of calmness and wisdom. He looks up at Yudhisthira with kindness and compassion.
"Ah, Yudhisthira, I am prepared to share with you the wisdom of the ages. Listen carefully, for the truth I speak is not for the faint of heart."
- **Timeline:** 0:10 to 0:20

**Clip 5: Bhishma's Story**
- **Visual Action:** Bhishma begins to tell a story, with a gentle smile on his face. The camera zooms in on his face, as he speaks.
- **Voiceover/Audio:** Bhishma's voice, with a tone of warmth and wisdom. He tells the story of a woman who sells milk, and the consequences of her actions.
"A woman travels to a village, carrying a pot of milk on her head. She is covered by a cloth, and does not notice that a venomous snake has been caught by an eagle. The snake's venom falls into the pot, and the milk is poisoned. The woman sells the milk to a Brahmin family, who drinks it for lunch. Unfortunately, they all die from the poison."
- **Timeline:** 0:20 to 0:40

**Clip 6: Discussion in Yamaloka**
- **Visual Action:** The scene shifts to Yamaloka, where a group of souls are discussing the consequences of their actions. The camera shows the different souls, each with a unique expression.
- **Voiceover/Audio:** The voices of the souls, with a tone of concern and debate. They discuss who should be held responsible for the woman's actions.
"Some say the woman should be held responsible, for she was the one who sold the poisoned milk. Others say the eagle should be held responsible, for it caught the snake and caused the venom to fall into the pot. But then, who is to blame? The snake, for it was caught and caused the venom to fall into the pot? Or the woman, for she did not notice the snake and sold the poisoned milk?"
- **Timeline:** 0:40 to 0:55

**Clip 7: Parrot's Story**
- **Visual Action:** The scene shifts to a parrot, who is sitting on a branch, looking wise. The camera shows the parrot's face, as it speaks.
- **Voiceover/Audio:** The parrot's voice, with a tone of wisdom. It tells the story of the woman, and the consequences of her actions.
"The parrot flew to Yamaloka, to listen to the discussion of the souls. It heard the debate, and realized that the woman's actions were not entirely her fault. She had been unaware of the snake's venom, and had not intended to harm anyone. The parrot returned to its home, and shared its wisdom with its wife."
- **Timeline:** 0:55 to 1:10

**Clip 8: Rishi's Lesson**
- **Visual Action:** The scene shifts to a Rishi, who is sitting in a forest, looking wise. The camera shows the Rishi's face, as he speaks.
- **Voiceover/Audio:** The Rishi's voice, with a tone of wisdom. He tells the story of the parrot, and the lesson it learned.
"The parrot learned a valuable lesson, about the consequences of our actions. We must always be aware of the impact of our actions, and strive to do good deeds. We must also be kind and compassionate, towards all living beings."
- **Timeline:** 1:10 to 1:25

**Clip 9: Yudhisthira's Realization**
- **Visual Action:** The scene shifts back to Yudhisthira, who is sitting on the bed of arrows, looking thoughtful. The camera shows Yudhisthira's face, as he speaks.
- **Voiceover/Audio:** Yudhisthira's voice, with a tone of realization. He understands the lesson of the parrot, and the importance of being aware of the impact of his actions.
"I see now, that my actions have consequences. I must always be aware of the impact of my actions, and strive to do good deeds. I must also be kind and compassionate, towards all living beings."
- **Timeline:** 1:25 to 1:40

**Clip 10: Bhishma's Final Words**
- **Visual Action:** The scene shifts back to Bhishma, who is lying on the bed of arrows, looking wise. The camera shows Bhishma's face, as he speaks.
- **Voiceover/Audio:** Bhishma's voice, with a tone of wisdom. He gives Yudhisthira his final words of advice.
"Remember, Yudhisthira, that the path of dharma is not always easy. But it is always right. Follow your conscience, and do what is right. And always remember, that the consequences of our actions are not always immediate. But they are always certain."
- **Timeline:** 1:40 to 2:00
--- END SCRIPT ---`;

    setApprovedScript(testScript);
    setActiveTab('images');
  };

  const clearTestData = () => {
    setApprovedScript(null);
    localStorage.removeItem('approvedScript');
    setImageJobs([]);
    setVideoJobs([]);
    setMessages([]);
    setActiveTab('script');
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const endPoint = activeTab === 'script' ? 'generate-script' : activeTab === 'images' ? 'generate-images' : 'generate-video';
    const wsUrl = `ws://localhost:8000/ws/${endPoint}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log(`Connected to WebSocket: ${wsUrl}`);

      // Only send clips for generation if we don't already have images
      if (activeTab === 'images' && approvedScript && imageJobs.length === 0) {
        const clips = [];
        const clipBlocks = approvedScript.split('**Clip').slice(1);
        
        for (const block of clipBlocks) {
          const titleMatch = block.match(/^\s*\d+:\s*(.*?)\*\*/);
          const visualMatch = block.match(/-\s*\*\*Visual Action:\*\*\s*(.*?)(?=-\s*\*\*|$)/s);
          const voiceoverMatch = block.match(/-\s*\*\*Voiceover\/Audio:\*\*\s*(.*?)(?=-\s*\*\*|$)/s);
          const timelineMatch = block.match(/-\s*\*\*Timeline:\*\*\s*\[?(.*?)\]?\s+to\s+\[?(.*?)\]?(?=\n|$)/);

          if (titleMatch || visualMatch || voiceoverMatch) {
            clips.push({
              title: titleMatch ? titleMatch[1].replace(/\[|\]/g, '').trim() : '',
              visual_action: visualMatch ? visualMatch[1].replace(/---\s*END SCRIPT\s*---/g, '').trim() : '',
              voiceover: voiceoverMatch ? voiceoverMatch[1].replace(/---\s*END SCRIPT\s*---/g, '').trim() : '',
              start_time: timelineMatch ? timelineMatch[1].trim() : '',
              end_time: timelineMatch ? timelineMatch[2].trim() : ''
            });
          }
        }
        
        console.log('Parsed clips:', clips);
        // Pre-populate our image jobs list as 'processing' so the UI shows spinners instantly
        setImageJobs(clips.map((c, idx) => ({
          clip_index: idx,
          title: c.title,
          status: 'processing',
          start_time: c.start_time,
          end_time: c.end_time,
          voiceover: c.voiceover,
          visual_action: c.visual_action,
          prompt: ''
        })));
        console.log('Sending clips payload to backend (Port 8000) via WebSocket:', clips);
        ws.send(JSON.stringify({ clips }));
      } else if (activeTab === 'video' && imageJobs.length > 0 && videoJobs.length === 0) {
        const allImagesDone = imageJobs.every(job => job.status === 'completed' && job.image_url);
        if (!allImagesDone) {
          setVideoGenerationStatus('Please wait for all images to finish generating before starting video generation.');
          return;
        }

        const clipsForVideo = imageJobs.map(job => {
          let url = job.image_url || '';
          if (url.startsWith('/')) {
            url = window.location.origin + url;
          }
          return {
            clip_index: job.clip_index,
            image_url: url,
            prompt: job.prompt
          };
        });

        setVideoJobs(imageJobs.map(job => ({
          clip_index: job.clip_index,
          status: 'processing'
        })));

        console.log('Sending clips payload for video generation:', clipsForVideo);
        ws.send(JSON.stringify({ clips: clipsForVideo }));
      }
    };

    ws.onmessage = (event) => {
      const data = event.data;
      console.log('Received WebSocket message:', data);

      // Backend sends [TURN_END] to signify it has finished streaming
      if (data === '[TURN_END]') {
        setIsGenerating(false);
        return;
      }

      // Try to parse as JSON for structured messages (like image generation updates)
      try {
        const jsonData = JSON.parse(data);
        
        if (jsonData.type === 'status') {
          // Status update message
          if (activeTab === 'video') {
            setVideoGenerationStatus(jsonData.message);
          } else {
            setImageGenerationStatus(jsonData.message);
          }
          return;
        }
        
        if (jsonData.type === 'video_generated') {
          setVideoJobs((prev) => 
            prev.map((job) => 
              job.clip_index === jsonData.clip_index
                ? { ...job, status: 'completed', video_url: jsonData.video_url }
                : job
            )
          );
          return;
        }

        if (jsonData.type === 'image_generated') {
          // Mark the corresponding job as completed and assign the returned base64 image URL
          setImageJobs((prev) => 
            prev.map((job) => 
              job.clip_index === jsonData.clip_index
                ? { 
                    ...job, 
                    status: 'completed', 
                    image_url: jsonData.image, 
                    prompt: jsonData.prompt 
                  }
                : job
            )
          );
          return;
        }

        if (jsonData.type === 'error') {
          console.error('Backend error:', jsonData.message);
          
          if (activeTab === 'video') {
            setVideoGenerationStatus(`Error: ${jsonData.message}`);
            const clipMatch = jsonData.message.match(/clip (\d+)/i);
            if (clipMatch && clipMatch[1]) {
              const clipIdx = parseInt(clipMatch[1], 10) - 1;
              setVideoJobs(prev => prev.map(job => 
                job.clip_index === clipIdx ? { ...job, status: 'failed' } : job
              ));
            }
          } else {
            setImageGenerationStatus(`Error: ${jsonData.message}`);
            // Try to identify which clip failed from the backend's error message
            const clipMatch = jsonData.message.match(/clip (\d+)/i);
            if (clipMatch && clipMatch[1]) {
              const clipIdx = parseInt(clipMatch[1], 10) - 1;
              setImageJobs(prev => prev.map(job => 
                job.clip_index === clipIdx ? { ...job, status: 'failed' } : job
              ));
            }
          }
          return;
        }
      } catch {
        // Not JSON, treat as regular text message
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
  }, [activeTab, approvedScript]);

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
      setImageJobs([]); // Clear previous images when a new script is approved
      
      // Close the WebSocket connection since we are done with the script generation phase
      wsRef.current?.close();
      
      // Optionally switch to next tab
      setActiveTab('images');
    }
  };

  const handleImageClick = (clipIndex: number) => {
    if (regeneratingClip !== null) return; // Don't allow selection during regeneration
    
    if (selectedClipIndex === clipIndex) {
      // Deselect if clicking the same image
      setSelectedClipIndex(null);
      setEditPrompt('');
      setStrength(0.75);
    } else {
      // Select the clicked image
      setSelectedClipIndex(clipIndex);
      setEditPrompt(''); // Reset prompt when selecting a new image
      setStrength(0.75);
    }
  };

  const handleImageError = (clipIndex: number) => {
    console.error(`Failed to load image for clip ${clipIndex}`);
    setImageLoadErrors(prev => new Set(prev).add(clipIndex));
  };

  const handleImageLoad = (clipIndex: number) => {
    console.log(`Successfully loaded image for clip ${clipIndex}`);
    setImageLoadErrors(prev => {
      const newSet = new Set(prev);
      newSet.delete(clipIndex);
      return newSet;
    });
  };

  const handleCancelEdit = () => {
    setSelectedClipIndex(null);
    setEditPrompt('');
    setStrength(0.75);
  };

  const handleRegenerateImage = async (clipIndex: number) => {
    if (!editPrompt.trim()) {
      alert('Please enter a prompt for the image');
      return;
    }

    const currentJob = imageJobs.find(job => job.clip_index === clipIndex);
    if (!currentJob) {
      alert('Clip not found');
      return;
    }

    const hasValidImage = currentJob.image_url && !imageLoadErrors.has(clipIndex);
    
    let baseImgUrl = hasValidImage ? currentJob.image_url : '';
    if (baseImgUrl && baseImgUrl.startsWith('/')) {
      baseImgUrl = window.location.origin + baseImgUrl;
    }

    try {
      setRegeneratingClip(clipIndex);
      
      // Update the job status to processing
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex ? { ...job, status: 'processing' } : job
      ));

      if (!hasValidImage) {
        // If no valid base image, inform user we'll generate from scratch
        console.log('No valid base image, generating from scratch');
      }

      const response = await fetch('http://localhost:8000/api/regenerate-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clip_index: clipIndex,
          prompt: editPrompt.trim(),
          base_image: baseImgUrl || '',
          strength: strength
        })
      });

      if (!response.ok) {
        throw new Error('Failed to regenerate image');
      }

      const result = await response.json();
      
      // Clear any previous load errors for this clip
      setImageLoadErrors(prev => {
        const newSet = new Set(prev);
        newSet.delete(clipIndex);
        return newSet;
      });
      
      // Update the image job with the new image
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex 
          ? { ...job, status: 'completed', image_url: result.image, prompt: editPrompt.trim() } 
          : job
      ));

      // Reset selection and prompt
      setSelectedClipIndex(null);
      setEditPrompt('');
    } catch (error) {
      console.error('Error regenerating image:', error);
      alert('Failed to regenerate image. Please try again.');
      
      // Revert status to completed or failed
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex ? { ...job, status: 'failed' } : job
      ));
    } finally {
      setRegeneratingClip(null);
    }
  };

  // const hasAssistantMessages = messages.some(msg => msg.role === 'assistant');

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <h1 className="text-2xl font-bold text-gray-900">Video Content Generator</h1>
            <div className="flex items-center gap-2">
              {/* Dev Mode Buttons */}
              <button
                onClick={loadTestScript}
                className="px-3 py-1.5 text-xs font-semibold bg-purple-100 text-purple-800 rounded-lg hover:bg-purple-200 transition-colors"
                title="Load test script and skip to image generation"
              >
                🧪 Load Test Script
              </button>
              {approvedScript && (
                <button
                  onClick={clearTestData}
                  className="px-3 py-1.5 text-xs font-semibold bg-gray-100 text-gray-800 rounded-lg hover:bg-gray-200 transition-colors"
                  title="Clear test data and reset"
                >
                  🗑️ Clear
                </button>
              )}
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold ${
                isConnected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
              }`}>
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                {isConnected ? 'Connected' : 'Disconnected'}
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 -mb-px">
            <button
              onClick={() => setActiveTab('script')}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'script'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              📝 Script Generator
            </button>
            <button
              onClick={() => setActiveTab('images')}
              disabled={!approvedScript}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'images'
                  ? 'border-blue-500 text-blue-600'
                  : approvedScript
                  ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  : 'border-transparent text-gray-300 cursor-not-allowed'
              }`}
            >
              🖼️ Images
            </button>
            <button
              onClick={() => setActiveTab('video')}
              disabled={!approvedScript}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'video'
                  ? 'border-blue-500 text-blue-600'
                  : approvedScript
                  ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  : 'border-transparent text-gray-300 cursor-not-allowed'
              }`}
            >
              🎬 Video
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'script' && (
          <div className="h-full flex flex-col max-w-5xl mx-auto p-6">
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-4">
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
                          : 'bg-gray-100 text-gray-900'
                      }`}>
                        <div className={`text-xs font-semibold mb-1 ${
                          msg.role === 'user' ? 'text-blue-100' : 'text-gray-500'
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
            <div className="mb-4">
              <button
                onClick={handleApproveScript}
                disabled={isGenerating}
                className="w-full py-3 px-6 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-md transition-colors flex items-center justify-center gap-2"
              >
                <span>✓</span>
                <span>Approve Script & Continue to Images</span>
              </button>
            </div>
            

            {/* {approvedScript && (
              <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center gap-2 text-green-800 font-semibold">
                  <span>✓</span>
                  <span>Script Approved! You can now generate images and videos.</span>
                </div>
              </div>
            )} */}

            {/* Input Area */}
            <div className="flex flex-col gap-3">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={!isConnected || isGenerating}
                placeholder={isGenerating ? "Agent is typing..." : "Type your message here... (Shift+Enter for new line)"}
                rows={4}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none disabled:bg-gray-100 disabled:cursor-not-allowed"
              />
              <button
                onClick={sendMessage}
                disabled={!isConnected || isGenerating || !input.trim()}
                className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-md transition-colors"
              >
                {isGenerating ? 'Generating...' : 'Send Message'}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'images' && (
          <div className="h-full overflow-y-auto">
            <div className="max-w-7xl mx-auto p-6">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-900 mb-2">🖼️ Image Generation</h2>
                <p className="text-gray-600">Generate storyboard images from your approved script</p>
              </div>

              {imageGenerationStatus && (
                <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-blue-800">{imageGenerationStatus}</p>
                </div>
              )}

              {imageJobs.length === 0 ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center text-gray-500">
                    <p className="text-lg mb-2">No images generated yet</p>
                    <p className="text-sm">Images will appear here as they are generated</p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {imageJobs.map((job) => (
                    <div key={job.clip_index} className={`bg-white rounded-lg shadow-md overflow-hidden border-2 transition-all ${
                      selectedClipIndex === job.clip_index ? 'border-blue-500 shadow-lg' : 'border-gray-200'
                    }`}>
                      <div 
                        className="aspect-square bg-white relative cursor-pointer hover:opacity-90 transition-opacity"
                        onClick={() => handleImageClick(job.clip_index)}
                      >
                        {job.status === 'completed' && job.image_url ? (
                          imageLoadErrors.has(job.clip_index) ? (
                            <div className="w-full h-full flex items-center justify-center text-orange-500 bg-orange-50">
                              <div className="text-center p-4">
                                <span className="text-4xl mb-2 block">🖼️</span>
                                <p className="text-sm font-semibold mb-1">Image Load Failed</p>
                                <p className="text-xs text-gray-600 mb-2">Click to regenerate</p>
                                <p className="text-xs text-gray-400 break-all px-2">{job.image_url.substring(0, 50)}...</p>
                              </div>
                            </div>
                          ) : (
                            <div className="w-full h-full bg-white flex items-center justify-center">
                              <img 
                                src={job.image_url} 
                                alt={job.title}
                                className="w-full h-full object-contain"
                                style={{ backgroundColor: 'white', display: 'block' }}
                                onError={() => handleImageError(job.clip_index)}
                                onLoad={() => handleImageLoad(job.clip_index)}
                                crossOrigin="anonymous"
                              />
                            </div>
                          )
                        ) : job.status === 'failed' ? (
                          <div className="w-full h-full flex items-center justify-center text-red-500">
                            <div className="text-center">
                              <span className="text-4xl mb-2 block">❌</span>
                              <p className="text-sm">Generation Failed</p>
                            </div>
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <div className="text-center">
                              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-2"></div>
                              <p className="text-sm text-gray-500">
                                {regeneratingClip === job.clip_index ? 'Regenerating...' : 'Generating...'}
                              </p>
                            </div>
                          </div>
                        )}
                        
                        {/* Status badge */}
                        <div className={`absolute top-2 right-2 px-2 py-1 rounded-full text-xs font-semibold ${
                          job.status === 'completed' ? 
                            imageLoadErrors.has(job.clip_index) ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800' :
                          job.status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {imageLoadErrors.has(job.clip_index) ? 'load error' : job.status}
                        </div>

                        {/* Click hint overlay */}
                        {job.status === 'completed' && selectedClipIndex !== job.clip_index && regeneratingClip === null && (
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 bg-black bg-opacity-20 transition-all">
                            <span className="text-white font-semibold text-sm bg-black bg-opacity-50 px-3 py-1 rounded">
                              {imageLoadErrors.has(job.clip_index) ? 'Click to regenerate' : 'Click to edit'}
                            </span>
                          </div>
                        )}
                      </div>
                      
                      <div className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h3 className="font-semibold text-gray-900 flex-1">
                            Clip {job.clip_index + 1}: {job.title}
                          </h3>
                        </div>
                        
                        <div className="text-xs text-gray-500 mb-2">
                          ⏱️ {job.start_time} - {job.end_time}
                        </div>
                        
                        {/* Show edit form when this clip is selected */}
                        {selectedClipIndex === job.clip_index ? (
                          <div className="space-y-3">
                            {imageLoadErrors.has(job.clip_index) && (
                              <div className="p-2 bg-orange-50 border border-orange-200 rounded text-xs text-orange-700">
                                ⚠️ Original image failed to load. New image will be generated from scratch.
                              </div>
                            )}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                {imageLoadErrors.has(job.clip_index) ? 'Generate New Image' : 'Edit Image Prompt'}
                              </label>
                              <textarea
                                value={editPrompt}
                                onChange={(e) => setEditPrompt(e.target.value)}
                                placeholder={
                                  imageLoadErrors.has(job.clip_index) 
                                    ? "Describe the image you want to generate..." 
                                    : "Describe how you want to modify this image..."
                                }
                                rows={4}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm resize-none"
                              />
                            </div>
                            {!imageLoadErrors.has(job.clip_index) && (
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Transformation Strength: {strength.toFixed(2)}
                                </label>
                                <input
                                  type="range"
                                  min="0"
                                  max="1"
                                  step="0.05"
                                  value={strength}
                                  onChange={(e) => setStrength(parseFloat(e.target.value))}
                                  className="w-full"
                                />
                                <div className="flex justify-between text-xs text-gray-500 mt-1">
                                  <span>Subtle (0.0)</span>
                                  <span>Moderate (0.75)</span>
                                  <span>Strong (1.0)</span>
                                </div>
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleRegenerateImage(job.clip_index)}
                                disabled={!editPrompt.trim() || regeneratingClip !== null}
                                className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors text-sm"
                              >
                                {regeneratingClip === job.clip_index ? 'Generating...' : imageLoadErrors.has(job.clip_index) ? 'Generate' : 'Regenerate'}
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                disabled={regeneratingClip !== null}
                                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 disabled:bg-gray-100 disabled:cursor-not-allowed text-gray-700 font-semibold rounded-lg transition-colors text-sm"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="text-sm text-gray-600 mb-2">
                              <p className="font-medium mb-1">Visual Action:</p>
                              <p className="text-xs line-clamp-2">{job.visual_action}</p>
                            </div>
                            
                            <div className="text-sm text-gray-600">
                              <p className="font-medium mb-1">Voiceover:</p>
                              <p className="text-xs line-clamp-2">{job.voiceover}</p>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Summary */}
              {imageJobs.length > 0 && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                  <div className="grid grid-cols-4 gap-4 text-center">
                    <div>
                      <div className="text-2xl font-bold text-gray-900">{imageJobs.length}</div>
                      <div className="text-xs text-gray-500">Total</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-yellow-600">
                        {imageJobs.filter(j => j.status === 'pending' || j.status === 'processing').length}
                      </div>
                      <div className="text-xs text-gray-500">Generating</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-green-600">
                        {imageJobs.filter(j => j.status === 'completed').length}
                      </div>
                      <div className="text-xs text-gray-500">Completed</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-red-600">
                        {imageJobs.filter(j => j.status === 'failed').length}
                      </div>
                      <div className="text-xs text-gray-500">Failed</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'video' && (
          <div className="h-full overflow-y-auto">
            <div className="max-w-7xl mx-auto p-6">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-900 mb-2">🎬 Video Generation</h2>
                <p className="text-gray-600">Generating video clips from your finalized images</p>
              </div>

              {videoGenerationStatus && (
                <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-blue-800">{videoGenerationStatus}</p>
                </div>
              )}

              {videoJobs.length === 0 && !videoGenerationStatus ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center text-gray-500">
                    <p className="text-lg mb-2">No video clips generated yet</p>
                    <p className="text-sm">Approve images first, then switch to the Video tab to generate.</p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {videoJobs.map((job) => {
                    const originalJob = imageJobs.find(i => i.clip_index === job.clip_index);
                    return (
                      <div key={job.clip_index} className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
                        <div className="aspect-video bg-black relative flex items-center justify-center">
                          {job.status === 'completed' && job.video_url ? (
                            <video 
                              src={job.video_url} 
                              controls 
                              loop 
                              className="w-full h-full object-contain bg-black"
                              crossOrigin="anonymous"
                            />
                          ) : job.status === 'failed' ? (
                            <div className="text-red-500 text-center p-4">
                              <span className="text-4xl mb-2 block">❌</span>
                              <p className="text-sm">Video Generation Failed</p>
                            </div>
                          ) : (
                            <div className="text-center p-4">
                              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-2"></div>
                              <p className="text-sm text-gray-400">Generating Video...</p>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <h3 className="font-semibold text-gray-900 mb-1">
                            Clip {job.clip_index + 1}: {originalJob?.title}
                          </h3>
                          <p className="text-xs text-blue-600 font-semibold mb-2">⏱️ Timeline: {originalJob?.start_time} - {originalJob?.end_time}</p>
                          <p className="text-sm text-gray-600 line-clamp-3 mb-2">
                            <span className="font-medium text-gray-800">Voiceover: </span>
                            {originalJob?.voiceover}
                          </p>
                          <p className="text-xs text-gray-500 line-clamp-2 italic">
                            "{originalJob?.prompt}"
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default VideoGen