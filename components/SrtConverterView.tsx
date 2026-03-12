
import React, { useState } from 'react';
import { Captions, Download, FileText, Copy, Check, Play, Settings2, Scissors, Timer } from 'lucide-react';

const SrtConverterView: React.FC = () => {
    const [inputText, setInputText] = useState('');
    const [generatedSrt, setGeneratedSrt] = useState('');
    const [secondsPerSegment, setSecondsPerSegment] = useState(15);
    const [intervalSeconds, setIntervalSeconds] = useState(5);
    const [copied, setCopied] = useState(false);

    const formatSrtTime = (totalSeconds: number) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = Math.floor(totalSeconds % 60);
        const ms = 0;

        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
    };

    const convertToSrt = () => {
        if (!inputText.trim()) return;

        // Regex para dividir o texto em sentenças mantendo a pontuação final (. ! ?)
        const sentences = inputText.trim().match(/[^.!?]+[.!?]+/g) || [inputText.trim()];
        
        const wordsPerSecond = 2.5; 
        const targetWordsPerSegment = secondsPerSegment * wordsPerSecond;
        
        const segments: string[] = [];
        let currentSegment = "";
        let currentWordCount = 0;

        sentences.forEach((sentence) => {
            const trimmedSentence = sentence.trim();
            const sentenceWordCount = trimmedSentence.split(/\s+/).length;

            if (currentWordCount + sentenceWordCount > targetWordsPerSegment && currentSegment !== "") {
                segments.push(currentSegment.trim());
                currentSegment = trimmedSentence;
                currentWordCount = sentenceWordCount;
            } else {
                currentSegment += (currentSegment === "" ? "" : " ") + trimmedSentence;
                currentWordCount += sentenceWordCount;
            }
        });

        if (currentSegment.trim()) {
            segments.push(currentSegment.trim());
        }

        let srtContent = '';
        let currentTime = 0;

        segments.forEach((text, index) => {
            const startTime = currentTime;
            const endTime = currentTime + secondsPerSegment;

            srtContent += `${index + 1}\n`;
            srtContent += `${formatSrtTime(startTime)} --> ${formatSrtTime(endTime)}\n`;
            srtContent += `${text}\n\n`;

            currentTime = endTime + intervalSeconds;
        });

        setGeneratedSrt(srtContent.trim());
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(generatedSrt);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleDownload = () => {
        const blob = new Blob([generatedSrt], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'legenda.srt';
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="h-full p-8 overflow-y-auto bg-[#0a0a0a]">
            <div className="max-w-3xl mx-auto">
                <div className="flex items-center gap-3 mb-8">
                    <div className="p-3 bg-[#151515] border border-white/10 text-white rounded-2xl shadow-lg">
                        <Captions size={24} className="animate-float text-blue-400" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-white font-marker tracking-widest">CONVERSOR SRT</h2>
                        <p className="text-sm text-gray-500">Divisão inteligente por sentenças e tempos inteiros.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-fade-in">
                    <div className="space-y-4">
                        <div className="bg-[#111] p-6 rounded-2xl border border-white/10 shadow-sm space-y-4 hover:border-white/20 transition-all">
                            <label className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest group">
                                <FileText size={14} className="transition-transform group-hover:scale-125 group-hover:text-blue-400" /> Texto de Entrada
                            </label>
                            <textarea
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                placeholder="Cole seu roteiro aqui..."
                                className="w-full h-64 p-4 bg-[#151515] border border-white/5 rounded-xl focus:ring-1 focus:ring-white outline-none resize-none text-sm leading-relaxed text-gray-300 placeholder-gray-600 transition-colors hover:border-white/20"
                            />
                            
                            <div className="flex flex-col gap-4 pt-2">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="group/set1">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                            <Settings2 size={10} className="transition-transform duration-500 group-hover/set1:animate-spin-slow group-hover/set1:text-white" /> Duração Bloco (s)
                                        </label>
                                        <input 
                                            type="number"
                                            min="1"
                                            max="60"
                                            value={secondsPerSegment}
                                            onChange={(e) => setSecondsPerSegment(Number(e.target.value))}
                                            className="w-full p-2 bg-[#151515] border-none rounded-lg text-sm font-bold text-white focus:ring-1 focus:ring-white transition-all hover:bg-[#222]"
                                        />
                                    </div>
                                    <div className="group/set2">
                                        <label className="block text-[9px] font-bold text-gray-500 uppercase mb-1 flex items-center gap-1">
                                            <Timer size={10} className="transition-transform duration-500 group-hover/set2:animate-spin-slow group-hover/set2:text-white" /> Intervalo/Pausa (s)
                                        </label>
                                        <input 
                                            type="number"
                                            min="0"
                                            max="60"
                                            value={intervalSeconds}
                                            onChange={(e) => setIntervalSeconds(Number(e.target.value))}
                                            className="w-full p-2 bg-[#151515] border-none rounded-lg text-sm font-bold text-gray-300 focus:ring-1 focus:ring-white transition-all hover:bg-[#222]"
                                        />
                                    </div>
                                </div>
                                <button
                                    onClick={convertToSrt}
                                    className="group w-full bg-white text-black px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-200 transition-all flex items-center justify-center gap-2 uppercase tracking-wide hover:scale-105 active:scale-95 shadow-md"
                                >
                                    <Play size={16} fill="currentColor" className="transition-transform group-hover:translate-x-1" /> Converter
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="bg-[#050505] p-6 rounded-2xl shadow-xl h-full flex flex-col border border-white/10 hover:border-white/20 transition-all">
                            <div className="flex items-center justify-between mb-4">
                                <label className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                                    Output SRT (Formatado)
                                </label>
                                <div className="flex gap-2">
                                    <button 
                                        onClick={handleCopy}
                                        disabled={!generatedSrt}
                                        className="group p-2 text-gray-500 hover:text-white transition-colors disabled:opacity-30 bg-[#151515] rounded-lg border border-white/5 hover:border-white/20"
                                        title="Copiar"
                                    >
                                        {copied ? <Check size={16} className="text-green-500 animate-wiggle" /> : <Copy size={16} className="transition-transform group-hover:scale-110" />}
                                    </button>
                                    <button 
                                        onClick={handleDownload}
                                        disabled={!generatedSrt}
                                        className="group p-2 text-gray-500 hover:text-white transition-colors disabled:opacity-30 bg-[#151515] rounded-lg border border-white/5 hover:border-white/20"
                                        title="Baixar"
                                    >
                                        <Download size={16} className="transition-transform group-hover:-translate-y-0.5" />
                                    </button>
                                </div>
                            </div>
                            
                            <div className="flex-1 bg-[#111] rounded-xl p-4 overflow-y-auto font-mono text-xs text-green-400 border border-white/5 scrollbar-hide">
                                {generatedSrt ? (
                                    <pre className="whitespace-pre-wrap">{generatedSrt}</pre>
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-gray-700 italic group-hover:text-gray-600 transition-colors">
                                        <Captions size={32} className="mb-2 opacity-20 animate-float" />
                                        <span>Aguardando conversão...</span>
                                    </div>
                                )}
                            </div>

                            {generatedSrt && (
                                <div className="mt-4 pt-4 border-t border-white/5 flex justify-between items-center">
                                    <span className="text-[10px] text-gray-600 font-medium">Pausa: {intervalSeconds}s</span>
                                    <button 
                                        onClick={handleDownload}
                                        className="group text-xs bg-white text-black px-4 py-1.5 rounded-full font-bold hover:bg-gray-200 transition-all flex items-center gap-1 shadow-md uppercase tracking-wide hover:scale-105"
                                    >
                                        <Download size={12} className="transition-transform group-hover:-translate-y-0.5" /> Salvar SRT
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="mt-12 bg-[#111] rounded-2xl border border-dashed border-white/10 p-6 flex items-start gap-4 hover:border-white/30 transition-colors group">
                    <div className="w-10 h-10 rounded-full bg-[#151515] text-white flex flex-shrink-0 items-center justify-center border border-white/5 group-hover:bg-[#222] transition-colors">
                        <Scissors size={20} className="text-gray-400 group-hover:text-white transition-colors group-hover:animate-pulse" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-white mb-1 uppercase tracking-wide">Intervalos de Silêncio</h4>
                        <p className="text-xs text-gray-500 leading-relaxed">
                            O sistema insere automaticamente pausas entre as legendas com base na configuração. 
                            Ideal para vídeos que precisam de "respiro" entre cenas.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SrtConverterView;
