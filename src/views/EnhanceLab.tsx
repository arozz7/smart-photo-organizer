import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { ArrowLeftIcon, DownloadIcon, RotateCwIcon, WandSparklesIcon } from 'lucide-react'
import BeforeAfterSlider from '../components/BeforeAfterSlider'
import { useAlert } from '../context/AlertContext'

export default function EnhanceLab() {
    const { photoId } = useParams() // Expecting /enhance/:photoId
    const navigate = useNavigate()
    const { showAlert } = useAlert()

    // State
    const [originalPath, setOriginalPath] = useState('')
    const [enhancedPath, setEnhancedPath] = useState('')
    const [loading, setLoading] = useState(false)
    const [modelLoading, setModelLoading] = useState(false)
    const [error, setError] = useState('')

    // Config
    const [task, setTask] = useState('upscale') // 'upscale' | 'restore_faces'
    const [modelName, setModelName] = useState('RealESRGAN_x4plus')
    const [faceEnhance, setFaceEnhance] = useState(false)

    // Fix: Use useLocation for proper state access
    // But since I am editing keeping existing structure:

    // Actually, I need to fetch if 'originalPath' is empty and 'statePhoto' is empty.
    useEffect(() => {
        const loadPhoto = async () => {
            if (originalPath) return;

            try {
                // @ts-ignore
                const photo = await window.ipcRenderer.invoke('db:getPhoto', parseInt(photoId));
                if (photo) {
                    setOriginalPath(photo.preview_cache_path || photo.file_path);
                } else {
                    setError('Photo not found');
                }
            } catch (err) {
                console.error(err);
                setError('Failed to load photo');
            }
        }

        // Pass location state check inside effect or rely on render?
        // Let's rely on fetch if render state is missing.
        loadPhoto();
    }, [photoId, originalPath])

    const handleEnhance = async () => {
        setLoading(true)
        setError('')
        try {
            // @ts-ignore
            const res = await window.ipcRenderer.invoke('ai:enhanceImage', {
                photoId: parseInt(photoId!),
                task,
                modelName,
                faceEnhance
            })

            if (res.success) {
                setEnhancedPath(res.outPath)
            } else {
                setError(res.error)
            }
        } catch (e: any) {
            setError(e.message)
        } finally {
            setLoading(false)
        }
    }

    const handleDownloadModel = async () => {
        setModelLoading(true)
        setError('')
        try {
            // @ts-ignore
            const res = await window.ipcRenderer.invoke('ai:downloadModel', { modelName })
            if (res.success) {
                showAlert({
                    title: 'Model Downloaded',
                    description: 'Model weights have been downloaded successfully!'
                });
            } else {
                setError(res.error)
            }
        } catch (e: any) {
            setError(e.message)
        } finally {
            setModelLoading(false)
        }
    }

    // Pseudo-loader for now until I fix the photo fetch
    // I will pass photo object via location state for MVP
    const location = useLocation()
    const statePhoto = location.state?.photo

    if (!statePhoto && !originalPath) {
        return <div className="p-10 text-text-primary">Loading photo... (Access via Library)</div>
    }

    const displayPath = originalPath || statePhoto?.file_path

    return (
        <div className="flex h-full bg-surface-0 text-text-primary">
            {/* Left Sidebar: Controls */}
            <div className="w-80 bg-surface-1 border-r border-border p-6 flex flex-col gap-6">
                <div>
                    <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-text-secondary hover:text-text-primary mb-4">
                        <ArrowLeftIcon /> Back
                    </button>
                    <h1 className="text-xl font-bold text-text-primary flex items-center gap-2">
                        <WandSparklesIcon className="text-accent" /> Enhance Lab
                    </h1>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase">Task</label>
                        <div className="flex bg-surface-0 rounded p-1">
                            <button
                                className={`flex-1 py-2 text-sm rounded ${task === 'upscale' ? 'bg-accent text-accent-contrast' : 'hover:bg-surface-3'}`}
                                onClick={() => {
                                    setTask('upscale');
                                    if (modelName === 'GFPGANv1.4') setModelName('RealESRGAN_x4plus');
                                }}
                            >
                                Upscale (x4)
                            </button>
                            <button
                                className={`flex-1 py-2 text-sm rounded ${task === 'restore_faces' ? 'bg-accent text-accent-contrast' : 'hover:bg-surface-3'}`}
                                onClick={() => { setTask('restore_faces'); setModelName('GFPGANv1.4'); }}
                            >
                                Restore Faces
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase">Model</label>
                        <select
                            className="w-full bg-surface-0 border border-border rounded p-2 text-sm"
                            value={modelName}
                            onChange={e => setModelName(e.target.value)}
                            disabled={task === 'restore_faces'}
                        >
                            {task === 'upscale' ? (
                                <>
                                    <option value="RealESRGAN_x4plus">Real-ESRGAN x4 Plus (General)</option>
                                    <option value="RealESRGAN_x4plus_anime_6B">Real-ESRGAN x4 Anime</option>
                                </>
                            ) : (
                                <option value="GFPGANv1.4">GFPGAN v1.4 (Faces)</option>
                            )}
                        </select>
                    </div>

                    {task === 'upscale' && (
                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="faceEnhance"
                                checked={faceEnhance}
                                onChange={e => setFaceEnhance(e.target.checked)}
                                className="w-4 h-4 rounded bg-surface-0 border-border text-accent focus:ring-accent"
                            />
                            <label htmlFor="faceEnhance" className="text-sm text-text-secondary select-none cursor-pointer">
                                Enhance Faces (Slower)
                            </label>
                        </div>
                    )}

                    <button
                        onClick={handleEnhance}
                        disabled={loading || modelLoading}
                        className="w-full py-3 bg-gradient-to-r from-accent to-accent hover:from-accent hover:to-accent text-text-primary rounded font-bold shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {loading ? <RotateCwIcon className="animate-spin" /> : <WandSparklesIcon />}
                        {loading ? 'Enhancing...' : 'Run Enhancement'}
                    </button>

                    {error && (
                        <div className="bg-danger/10 border border-danger/50 text-danger p-3 rounded text-xs">
                            {error}
                            {(error.includes('not found') || error.includes('Model')) && (
                                <button
                                    onClick={handleDownloadModel}
                                    disabled={modelLoading}
                                    className="mt-2 w-full bg-danger/10 hover:bg-danger/15 border border-danger text-danger py-1 rounded flex items-center justify-center gap-2"
                                >
                                    {modelLoading ? <RotateCwIcon className="animate-spin" /> : <DownloadIcon />}
                                    Download Model Weights
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Right Area: Preview */}
            <div className="flex-1 bg-stage relative flex items-center justify-center overflow-hidden">
                {enhancedPath ? (
                    <BeforeAfterSlider
                        originalSrc={`local-resource://${encodeURIComponent(displayPath.replace(/\\/g, '/'))}`}
                        enhancedSrc={`local-resource://${encodeURIComponent(enhancedPath.replace(/\\/g, '/'))}?t=${Date.now()}`}
                    />
                ) : (
                    <img
                        src={`local-resource://${encodeURIComponent(displayPath.replace(/\\/g, '/'))}`}
                        className="max-w-full max-h-full object-contain"
                    />
                )}
            </div>
        </div>
    )
}
