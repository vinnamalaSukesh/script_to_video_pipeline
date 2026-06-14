import React, { useState, useEffect, useRef } from 'react';

interface Clip {
  title: string;
  visual_action: string;
  voiceover: string;
  start_time: string;
  end_time: string;
}

interface ImageJob {
  clip_index: number;
  title: string;
  image_url?: string;
}

interface CharacterJob {
  name: string;
  image_url?: string;
}

interface VideoJob {
  clip_index: number;
  title: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  video_url?: string;
}

function Video_generator() {
  const [videoJobs, setVideoJobs] = useState<VideoJob[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    const generateVideos = async () => {
      setIsGenerating(true);
      setStatusMessage('Preparing data for video generation...');

      const scriptStr = localStorage.getItem('approvedScript');
      const imagesStr = localStorage.getItem('generatedImages');
      const charactersStr = localStorage.getItem('generatedCharacters');

      if (!scriptStr || !imagesStr) {
        setStatusMessage('Missing script or images. Please go back to the previous steps.');
        setIsGenerating(false);
        return;
      }

      // Parse clips
      const clips: Clip[] = [];
      const clipBlocks = scriptStr.split('**Clip').slice(1);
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

      const imageJobs: ImageJob[] = JSON.parse(imagesStr);
      const characterJobs: CharacterJob[] = charactersStr ? JSON.parse(charactersStr) : [];

      // Initialize video jobs state
      const initialVideoJobs: VideoJob[] = clips.map((c, i) => ({
        clip_index: i,
        title: c.title,
        status: 'processing'
      }));
      setVideoJobs(initialVideoJobs);

      // Prepare request payload for POST endpoint
      const base_images = imageJobs.map(job => {
        let url = job.image_url || '';
        if (url.startsWith('/')) {
          url = window.location.origin + url;
        }
        return url;
      });
      const character_images: Record<string, string> = {};
      
      characterJobs.forEach(char => {
        if (char.image_url) {
          let url = char.image_url;
          if (url.startsWith('/')) {
            url = window.location.origin + url;
          }
          character_images[char.name] = url;
        }
      });

      setStatusMessage(`Generating videos for ${clips.length} clips... This may take several minutes depending on hardware.`);

      try {
        const response = await fetch('http://localhost:8000/ws/clip-wise-video-generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            script: { clips },
            base_images,
            character_images
          })
        });

        if (!response.ok) {
          throw new Error('Failed to generate videos from backend');
        }

        const data = await response.json();
        
        if (data.video_urls && Array.isArray(data.video_urls)) {
          setVideoJobs(prev => prev.map((job, idx) => {
            let url = data.video_urls[idx];
            
            // If the backend returned a raw base64 string, format it as a data URI
            if (url && !url.startsWith('http') && !url.startsWith('data:')) {
              url = `data:video/mp4;base64,${url}`;
            }
            
            return { ...job, status: url ? 'completed' : 'failed', video_url: url };
          }));
          setStatusMessage('Video generation completed successfully!');
        } else {
          throw new Error('Invalid response format');
        }
      } catch (error) {
        console.error('Error generating videos:', error);
        setStatusMessage('An error occurred during video generation. Check backend console for details.');
        setVideoJobs(prev => prev.map(job => ({ ...job, status: 'failed' })));
      } finally {
        setIsGenerating(false);
      }
    };

    generateVideos();
  }, []);

  return (
    <div className="h-full overflow-y-auto w-full flex-1 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-white mb-2">🎬 Video Generation</h2>
          <p className="text-gray-400">Generating final video segments with maintained character consistency</p>
        </div>

        {statusMessage && (
          <div className="mb-6 p-4 bg-blue-900/30 border border-blue-700 rounded-lg">
            <div className="flex items-center gap-3">
              {isGenerating && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400"></div>}
              <p className="text-blue-300">{statusMessage}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {videoJobs.map((job) => (
            <div key={job.clip_index} className="bg-gray-700 rounded-lg shadow-md overflow-hidden border border-gray-600 flex flex-col">
              <div className="aspect-video bg-gray-900 relative flex items-center justify-center border-b border-gray-600">
                {job.status === 'completed' && job.video_url ? (
                  <video 
                    src={job.video_url} 
                    controls 
                    loop 
                    className="w-full h-full object-contain"
                    crossOrigin="anonymous"
                  />
                ) : job.status === 'failed' ? (
                  <div className="text-red-400 text-center p-4">
                    <span className="text-4xl mb-2 block">❌</span>
                    <p className="text-sm font-semibold">Generation Failed</p>
                  </div>
                ) : (
                  <div className="text-center p-4 flex flex-col items-center">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#DFA23E] mb-3"></div>
                    <p className="text-sm text-gray-400 font-semibold">Generating Clip...</p>
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-white">
                  Clip {job.clip_index + 1}: {job.title}
                </h3>
                <div className={`mt-2 inline-block px-2 py-1 rounded-full text-xs font-semibold ${
                  job.status === 'completed' ? 'bg-green-900/50 text-green-400' :
                  job.status === 'failed' ? 'bg-red-900/50 text-red-400' :
                  'bg-yellow-900/50 text-yellow-400'
                }`}>
                  {job.status.toUpperCase()}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Video_generator;