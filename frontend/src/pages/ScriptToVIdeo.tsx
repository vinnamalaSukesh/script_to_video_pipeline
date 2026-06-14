import { useState } from "react";
type Tab = 'script' | 'images' | 'characters' | 'video';
import Script_generator from "../components/script_generator";
import Image_generator from "../components/base_image_generator";
import Character_images from "../components/character_images";
import Video_generator from "../components/video_generator";

const yellow = '#DFA23E';
const green = '#7ad336';
const blue = '#b1d6e7';
const red = '#E07F78';
function ScriptToVIdeo() {
    const [activeTab, setActiveTab] = useState<Tab>('script');

    const getTabStyle = (tab: Tab) => {
        if (activeTab !== tab) return undefined;

        const colors: Record<Tab, string> = {
            script: yellow,
            images: green,
            characters: blue,
            video: red,
        };

        return { backgroundColor: colors[tab] };
    };

    const getTabClass = (tab: Tab) =>
        `px-6 py-2 rounded-md font-medium transition-colors duration-200 ${
            activeTab === tab
                ? 'text-gray-900 shadow-lg'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
        }`;

  return (
    <div className="min-h-screen bg-gray-900 text-white p-6">
        <div className="flex flex-wrap gap-4 border-b border-gray-700 pb-2">
            <button
                className={getTabClass('script')}
                style={getTabStyle('script')}
                onClick={() => setActiveTab('script')}
            >
                Script Generator
            </button>
            <button
                className={getTabClass('images')}
                style={getTabStyle('images')}
                onClick={() => setActiveTab('images')}
            >
                Image Generator
            </button>
            <button
                className={getTabClass('characters')}
                style={getTabStyle('characters')}
                onClick={() => setActiveTab('characters')}
            >
                Character Images
            </button>
            <button
                className={getTabClass('video')}
                style={getTabStyle('video')}
                onClick={() => setActiveTab('video')}
            >
                Video Generator
            </button>
        </div>
        <div className="flex flex-col bg-gray-800 rounded-lg p-2 shadow-xl border border-gray-700 min-h-[90vh]">
            {activeTab === 'script' ? <Script_generator onApprove={() => setActiveTab('images')} />
            : activeTab === 'images' ? <Image_generator onApprove={() => setActiveTab('characters')} />
            : activeTab === 'characters' ? <Character_images onProceedToVideo={() => setActiveTab('video')} />
            : activeTab === 'video' ? <Video_generator />
            : null
            }
        </div>
    </div>
  )
}

export default ScriptToVIdeo