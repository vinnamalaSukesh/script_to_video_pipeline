import React, { useState, useEffect, useRef } from 'react';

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

interface BaseImageGeneratorProps {
  onApprove?: () => void;
}

function Base_image_generator({ onApprove }: BaseImageGeneratorProps = {}) {
  const [imageJobs, setImageJobs] = useState<ImageJob[]>(() => {
    const saved = localStorage.getItem('generatedImages');
    return saved ? JSON.parse(saved) : [];
  });
  const [imageGenerationStatus, setImageGenerationStatus] = useState<string>(() => (
    localStorage.getItem('approvedScript')
      ? ''
      : 'No approved script found. Please go back to the Script Generator.'
  ));
  const [selectedClipIndex, setSelectedClipIndex] = useState<number | null>(null);
  const [editPrompt, setEditPrompt] = useState<string>('');
  const [regeneratingClip, setRegeneratingClip] = useState<number | null>(null);
  const [strength, setStrength] = useState<number>(0.75);
  const [imageLoadErrors, setImageLoadErrors] = useState<Set<number>>(new Set());
  const [isConnected, setIsConnected] = useState(false);
  
  const wsRef = useRef<WebSocket | null>(null);
  const hasStartedRef = useRef(false); // Used to prevent double execution in React StrictMode

  useEffect(() => {
    const script = localStorage.getItem('approvedScript');
    
    if (!script) return;

    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    // Check if we already have images in cache to avoid re-triggering generation
    const savedImagesStr = localStorage.getItem('generatedImages');
    const hasSavedImages = savedImagesStr && JSON.parse(savedImagesStr).length > 0;

    const wsUrl = `ws://localhost:8000/ws/generate-images`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log(`Connected to WebSocket: ${wsUrl}`);

      if (hasSavedImages) {
        console.log("Images loaded from cache, skipping automatic generation.");
        return;
      }

      // Parse the script clips
      const clips = [];
      const clipBlocks = script.split('**Clip').slice(1);
      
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

      console.log('Sending clips payload to backend via WebSocket:', clips);
      ws.send(JSON.stringify({ clips }));
    };

    ws.onmessage = (event) => {
      const data = event.data;
      if (data === '[TURN_END]') return;

      try {
        const jsonData = JSON.parse(data);
        
        if (jsonData.type === 'status') {
          setImageGenerationStatus(jsonData.message);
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
          setImageGenerationStatus(`Error: ${jsonData.message}`);
          
          const clipMatch = jsonData.message.match(/clip (\d+)/i);
          if (clipMatch && clipMatch[1]) {
            const clipIdx = parseInt(clipMatch[1], 10) - 1;
            setImageJobs(prev => prev.map(job => 
              job.clip_index === clipIdx ? { ...job, status: 'failed' } : job
            ));
          }
          return;
        }
      } catch {
        // Not JSON, ignore for images generator
      }
    };

    ws.onclose = () => setIsConnected(false);
    ws.onerror = (error) => console.error("WebSocket error:", error);

    return () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, []);

  // Persist generated jobs to localStorage so Video/Character tabs can read them
  useEffect(() => {
    if (imageJobs.length > 0) {
      localStorage.setItem('generatedImages', JSON.stringify(imageJobs));
    }
  }, [imageJobs]);

  const loadStaticImages = () => {
    const script = localStorage.getItem('approvedScript');
    if (!script) {
      alert('No approved script found in localStorage.');
      return;
    }

    const clips = [];
    const clipBlocks = script.split('**Clip').slice(1);
    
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
    
    const devJobs: ImageJob[] = clips.map((c, idx) => ({
      ...c,
      clip_index: idx,
      status: 'completed',
      image_url: `/clip${idx + 1}.png`,
      prompt: 'Static Dev Mode Image'
    }));

    setImageJobs(devJobs);
    setImageGenerationStatus('Loaded static images from public folder for development.');
  };

  const handleImageClick = (clipIndex: number) => {
    if (regeneratingClip !== null) return; // Don't allow selection during regeneration
    
    if (selectedClipIndex === clipIndex) {
      setSelectedClipIndex(null);
      setEditPrompt('');
      setStrength(0.75);
    } else {
      setSelectedClipIndex(clipIndex);
      setEditPrompt(''); 
      setStrength(0.75);
    }
  };

  const handleImageError = (clipIndex: number) => {
    console.error(`Failed to load image for clip ${clipIndex}`);
    setImageLoadErrors(prev => new Set(prev).add(clipIndex));
  };

  const handleImageLoad = (clipIndex: number) => {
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
    if (!currentJob) return;

    const hasValidImage = currentJob.image_url && !imageLoadErrors.has(clipIndex);
    
    let baseImgUrl = hasValidImage ? currentJob.image_url : '';
    if (baseImgUrl && baseImgUrl.startsWith('/')) {
      baseImgUrl = window.location.origin + baseImgUrl;
    }

    try {
      setRegeneratingClip(clipIndex);
      
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex ? { ...job, status: 'processing' } : job
      ));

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

      if (!response.ok) throw new Error('Failed to regenerate image');

      const result = await response.json();
      
      setImageLoadErrors(prev => {
        const newSet = new Set(prev);
        newSet.delete(clipIndex);
        return newSet;
      });
      
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex 
          ? { ...job, status: 'completed', image_url: result.image, prompt: editPrompt.trim() } 
          : job
      ));

      setSelectedClipIndex(null);
      setEditPrompt('');
    } catch (error) {
      console.error('Error regenerating image:', error);
      alert('Failed to regenerate image. Please try again.');
      setImageJobs(prev => prev.map(job => 
        job.clip_index === clipIndex ? { ...job, status: 'failed' } : job
      ));
    } finally {
      setRegeneratingClip(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto w-full flex-1">
      <div className="max-w-7xl mx-auto p-6">
        <div className="mb-6 flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">🖼️ Image Generation</h2>
            <p className="text-gray-400">Generate storyboard images from your approved script</p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={loadStaticImages}
              className="px-3 py-1.5 text-xs font-semibold bg-purple-900/50 text-purple-400 rounded-lg hover:bg-purple-900/70 transition-colors border border-purple-700/50 whitespace-nowrap"
              title="Load static images (clip1.png...clip10.png)"
            >
              🧪 Load Static Images
            </button>
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold ${
              isConnected ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
              {isConnected ? 'Connected' : 'Disconnected'}
            </div>
          </div>
        </div>

        {imageGenerationStatus && (
          <div className="mb-4 p-4 bg-blue-900/30 border border-blue-700 rounded-lg">
            <p className="text-blue-300">{imageGenerationStatus}</p>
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
              <div key={job.clip_index} className={`bg-gray-700 rounded-lg shadow-md overflow-hidden border-2 transition-all ${
                selectedClipIndex === job.clip_index ? 'border-[#DFA23E] shadow-lg' : 'border-gray-600'
              }`}>
                <div 
                  className="aspect-square bg-gray-900 relative cursor-pointer hover:opacity-90 transition-opacity"
                  onClick={() => handleImageClick(job.clip_index)}
                >
                  {job.status === 'completed' && job.image_url ? (
                    imageLoadErrors.has(job.clip_index) ? (
                      <div className="w-full h-full flex items-center justify-center text-orange-400 bg-orange-900/30">
                        <div className="text-center p-4">
                          <span className="text-4xl mb-2 block">🖼️</span>
                          <p className="text-sm font-semibold mb-1">Image Load Failed</p>
                          <p className="text-xs text-gray-400 mb-2">Click to regenerate</p>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full h-full bg-gray-900 flex items-center justify-center">
                        <img 
                          src={job.image_url} 
                          alt={job.title}
                          className="w-full h-full object-contain"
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
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#DFA23E] mx-auto mb-2"></div>
                        <p className="text-sm text-gray-400">
                          {regeneratingClip === job.clip_index ? 'Regenerating...' : 'Generating...'}
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {/* Status badge */}
                  <div className={`absolute top-2 right-2 px-2 py-1 rounded-full text-xs font-semibold ${
                    job.status === 'completed' ? 
                      imageLoadErrors.has(job.clip_index) ? 'bg-orange-900/80 text-orange-300' : 'bg-green-900/80 text-green-300' :
                    job.status === 'failed' ? 'bg-red-900/80 text-red-300' :
                    'bg-yellow-900/80 text-yellow-300'
                  }`}>
                    {imageLoadErrors.has(job.clip_index) ? 'load error' : job.status}
                  </div>
                </div>
                
                <div className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <h3 className="font-semibold text-white flex-1">
                      Clip {job.clip_index + 1}: {job.title}
                    </h3>
                  </div>
                  
                  <div className="text-xs text-gray-400 mb-2">
                    ⏱️ {job.start_time} - {job.end_time}
                  </div>
                  
                  {selectedClipIndex === job.clip_index ? (
                    <div className="space-y-3 mt-4">
                      {imageLoadErrors.has(job.clip_index) && (
                        <div className="p-2 bg-orange-900/30 border border-orange-700 rounded text-xs text-orange-300">
                          ⚠️ Original image failed to load. New image will be generated from scratch.
                        </div>
                      )}
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">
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
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[#DFA23E] focus:border-transparent text-sm resize-none"
                        />
                      </div>
                      {!imageLoadErrors.has(job.clip_index) && (
                        <div>
                          <label className="block text-sm font-medium text-gray-300 mb-1">
                            Transformation Strength: {strength.toFixed(2)}
                          </label>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={strength}
                            onChange={(e) => setStrength(parseFloat(e.target.value))}
                            className="w-full accent-[#DFA23E]"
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
                          className="flex-1 py-2 px-4 bg-[#DFA23E] hover:bg-[#c28c35] disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-gray-900 font-semibold rounded-lg transition-colors text-sm"
                        >
                          {regeneratingClip === job.clip_index ? 'Generating...' : imageLoadErrors.has(job.clip_index) ? 'Generate' : 'Regenerate'}
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          disabled={regeneratingClip !== null}
                          className="px-4 py-2 bg-gray-600 hover:bg-gray-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-sm text-gray-300 mb-2">
                        <p className="font-medium mb-1">Visual Action:</p>
                        <p className="text-xs line-clamp-2 text-gray-400">{job.visual_action}</p>
                      </div>
                      
                      <div className="text-sm text-gray-300">
                        <p className="font-medium mb-1">Voiceover:</p>
                        <p className="text-xs line-clamp-2 text-gray-400">{job.voiceover}</p>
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
          <div className="mt-6 p-4 bg-gray-700 border border-gray-600 rounded-lg">
            <div className="grid grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-white">{imageJobs.length}</div>
                <div className="text-xs text-gray-400">Total</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-yellow-400">
                  {imageJobs.filter(j => j.status === 'pending' || j.status === 'processing').length}
                </div>
                <div className="text-xs text-gray-400">Generating</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-400">
                  {imageJobs.filter(j => j.status === 'completed').length}
                </div>
                <div className="text-xs text-gray-400">Completed</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-400">
                  {imageJobs.filter(j => j.status === 'failed').length}
                </div>
                <div className="text-xs text-gray-400">Failed</div>
              </div>
            </div>
            
            {/* Approve Button */}
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => onApprove && onApprove()}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-md transition-colors flex items-center justify-center gap-2"
              >
                <span>✓</span>
                <span>Approve Images & Continue to Characters</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Base_image_generator