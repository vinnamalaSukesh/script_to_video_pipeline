import { useState, useEffect, useRef } from 'react';

interface Clip {
  title: string;
  visual_action: string;
  voiceover: string;
  start_time: string;
  end_time: string;
}

interface CharacterJob {
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  image_url?: string;
  prompt?: string;
  base_image?: string;
  strength?: number;
}

const STATIC_CHARACTER_FILES = [
  'bhishma.webp',
  'bramhin.jpg',
  'eagle.avif',
  'krishna.png',
  'parrot.jpg',
  'rishi.webp',
  'snake.webp',
  'soul.jpg',
  'woman.webp',
  'yudhitira.webp'
];

const toDisplayName = (fileName: string) => {
  const base = fileName.replace(/\.[^/.]+$/, '');
  return base.charAt(0).toUpperCase() + base.slice(1);
};

interface CharacterImagesProps {
  onProceedToVideo?: () => void;
}

function Character_images({ onProceedToVideo }: CharacterImagesProps = {}) {
  const [characters, setCharacters] = useState<CharacterJob[]>(() => {
    if (typeof window === 'undefined') return [];
    const saved = localStorage.getItem('generatedCharacters');
    return saved ? JSON.parse(saved) : [];
  });
  const [statusMessage, setStatusMessage] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('approvedScript') ? '' : 'No approved script found in localStorage.';
  });
  const [isLoading, setIsLoading] = useState(false);
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (characters.length > 0) {
      localStorage.setItem('generatedCharacters', JSON.stringify(characters));
    }
  }, [characters]);

  useEffect(() => {
    const script = localStorage.getItem('approvedScript');
    if (!script) {
      return;
    }

    const savedCharacters = localStorage.getItem('generatedCharacters');
    if (savedCharacters) {
      return;
    }

    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    // Parse clips from local storage script
    const clips: Clip[] = [];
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

    const extractCharacters = async () => {
      setIsLoading(true);
      setStatusMessage('Analyzing script and extracting characters...');
      
      try {
        // Note: Even though the endpoint has '/ws/' in its path, it is a POST request per the backend code
        const response = await fetch('http://localhost:8000/ws/character-images', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ clips })
        });

        if (!response.ok) {
          throw new Error('Failed to extract characters from backend');
        }

        const data = await response.json();
        
        if (data.characters && Array.isArray(data.characters)) {
          const extractedJobs: CharacterJob[] = data.characters.map((charName: string) => ({
            name: charName,
            status: 'pending',
            prompt: `Portrait of ${charName}, highly detailed concept art, cinematic lighting, full face`,
            base_image: '',
            strength: 0.75
          }));
          setCharacters(extractedJobs);
          setStatusMessage('Characters extracted successfully!');
        } else {
          setStatusMessage('No characters were identified from the script.');
        }
      } catch (error) {
        console.error('Error fetching characters:', error);
        setStatusMessage('Error extracting characters. Check the console for more details.');
      } finally {
        setIsLoading(false);
      }
    };

    extractCharacters();
  }, []);

  const totalCharacters = characters.length;
  const completedCharacters = characters.filter(
    (char) => char.status === 'completed' && !!char.image_url
  ).length;
  const canProceedToVideo = totalCharacters > 0 && completedCharacters === totalCharacters;

  const handleFileUpload = (index: number, file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setCharacters(prev => prev.map((c, i) => i === index ? { ...c, base_image: base64 } : c));
    };
    reader.readAsDataURL(file);
  };

  const handleUseUploadedImage = (index: number) => {
    setCharacters(prev => prev.map((c, i) => {
      if (i === index && c.base_image) {
        return { ...c, status: 'completed', image_url: c.base_image };
      }
      return c;
    }));
  };

  const handleGenerateCharacter = async (index: number) => {
    const char = characters[index];
    if (!char.prompt?.trim()) {
      alert('Please provide a prompt for the character.');
      return;
    }

    setCharacters(prev => prev.map((c, i) => i === index ? { ...c, status: 'processing' } : c));

    let baseImgUrl = char.base_image || '';
    if (baseImgUrl.startsWith('/')) {
      baseImgUrl = window.location.origin + baseImgUrl;
    }

    try {
      const response = await fetch('http://localhost:8000/api/regenerate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clip_index: index, // Backend accepts any integer here
          prompt: char.prompt,
          base_image: baseImgUrl,
          strength: char.strength ?? 0.75
        })
      });

      if (!response.ok) throw new Error('Generation failed');

      const result = await response.json();
      setCharacters(prev => prev.map((c, i) => i === index ? { ...c, status: 'completed', image_url: result.image } : c));
    } catch (error) {
      console.error(error);
      setCharacters(prev => prev.map((c, i) => i === index ? { ...c, status: 'failed' } : c));
      alert('Failed to generate image. Please try again.');
    }
  };

  const loadStaticCharacterCache = () => {
    const staticJobs: CharacterJob[] = STATIC_CHARACTER_FILES.map((fileName) => ({
      name: toDisplayName(fileName),
      status: 'completed',
      image_url: `/characters/${fileName}`,
      prompt: `Static character image for ${toDisplayName(fileName)}`,
      base_image: '',
      strength: 0.75
    }));

    setCharacters(staticJobs);
    localStorage.setItem('generatedCharacters', JSON.stringify(staticJobs));
    setStatusMessage('Loaded static character cache from /public/characters for video testing.');
  };

  return (
    <div className="h-full overflow-y-auto w-full flex-1 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-white mb-2">🎭 Character Setup</h2>
          <p className="text-gray-400">Review the characters detected in your script to maintain consistency across scenes</p>
        </div>

        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={loadStaticCharacterCache}
            className="px-3 py-1.5 text-xs font-semibold bg-purple-900/50 text-purple-400 rounded-lg hover:bg-purple-900/70 transition-colors border border-purple-700/50 whitespace-nowrap"
            title="Load static characters from public/characters and cache them"
          >
            🧪 Load Static Character Cache
          </button>
        </div>

        {statusMessage && (
          <div className="mb-6 p-4 bg-blue-900/30 border border-blue-700 rounded-lg">
            <div className="flex items-center gap-3">
              {isLoading && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-400"></div>}
              <p className="text-blue-300">{statusMessage}</p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-8">
          {characters.map((char, index) => (
            <div key={index} className="bg-gray-700 rounded-lg shadow-md overflow-hidden border border-gray-600 flex flex-col md:flex-row">
              
              {/* Left Side: Image Preview */}
              <div className="w-full md:w-1/3 lg:w-1/4 aspect-square bg-gray-800 relative flex items-center justify-center border-r border-gray-600">
                {char.image_url ? (
                  <img src={char.image_url} alt={char.name} className="w-full h-full object-cover" />
                ) : char.base_image ? (
                  <div className="relative w-full h-full">
                    <img src={char.base_image} alt={`${char.name} reference`} className="w-full h-full object-cover opacity-60" />
                    <div className="absolute inset-0 flex items-center justify-center">
                       <span className="bg-black/70 px-3 py-1 rounded text-xs text-white">Reference Uploaded</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center p-4">
                    <span className="text-5xl mb-2 block">👤</span>
                    <p className="text-sm text-gray-400 italic">No image generated yet</p>
                  </div>
                )}

                {/* Processing Overlay */}
                {char.status === 'processing' && (
                  <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#DFA23E] mb-3"></div>
                    <p className="text-sm font-semibold">Generating...</p>
                  </div>
                )}
              </div>

              {/* Right Side: Controls */}
              <div className="p-6 flex flex-col flex-1 gap-4">
                <h3 className="font-bold text-2xl text-white mb-2">{char.name}</h3>
                
                <div className="flex-1 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">
                      Reference Image (Optional for Image-to-Image)
                    </label>
                    <div className="flex items-center gap-3">
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => handleFileUpload(index, e.target.files?.[0] || null)}
                        className="block w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-gray-600 file:text-white hover:file:bg-gray-500 transition-colors"
                      />
                      {char.base_image && (
                        <button onClick={() => setCharacters(prev => prev.map((c, i) => i === index ? { ...c, base_image: '' } : c))} className="text-red-400 hover:text-red-300 text-xs whitespace-nowrap">
                          ✕ Clear
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1">Character Prompt</label>
                    <textarea
                      value={char.prompt || ''}
                      onChange={(e) => setCharacters(prev => prev.map((c, i) => i === index ? { ...c, prompt: e.target.value } : c))}
                      placeholder={`Describe how ${char.name} should look...`}
                      rows={3}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[#DFA23E] focus:border-transparent text-sm resize-none"
                    />
                  </div>

                  {char.base_image && (
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Transformation Strength: {char.strength?.toFixed(2)}</label>
                      <input type="range" min="0" max="1" step="0.05" value={char.strength || 0.75} onChange={(e) => setCharacters(prev => prev.map((c, i) => i === index ? { ...c, strength: parseFloat(e.target.value) } : c))} className="w-full accent-[#DFA23E]" />
                    </div>
                  )}
                </div>

                <div className="mt-auto flex gap-3">
                  {char.base_image && (
                    <button 
                      disabled={char.status === 'processing'}
                      className="flex-1 py-3 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-colors text-sm shadow-md"
                      onClick={() => handleUseUploadedImage(index)}
                    >
                      Use Uploaded Image
                    </button>
                  )}
                  
                  <button 
                    disabled={char.status === 'processing'}
                    className="flex-1 py-3 px-4 bg-[#DFA23E] hover:bg-[#c28c35] disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-gray-900 font-bold rounded-lg transition-colors text-sm shadow-md"
                    onClick={() => handleGenerateCharacter(index)}
                  >
                    {char.status === 'processing' ? 'Generating...' : char.base_image ? 'AI Edit Reference' : 'Generate from Text'}
                  </button>
                </div>
              </div>
            </div>
          ))}

          {characters.length > 0 && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => onProceedToVideo?.()}
                disabled={!canProceedToVideo}
                className="py-3 px-6 bg-[#E07F78] hover:bg-[#cc706a] disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-colors shadow-md"
                title={
                  canProceedToVideo
                    ? 'Continue to video generation'
                    : 'Complete all character images before proceeding'
                }
              >
                Proceed to Video Creation
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Character_images;