import { createEffect, createSignal, For, on, onCleanup, onMount, Show, type JSX } from "solid-js";
import { useAppContext } from "../providers/app";
import { encodePath, formatBytes, isAudio, isVideoOrAudio } from "../../utils/util";
import { useAccess } from "../../utils/access-hook";
import Panel from "./panel";
import Icon from "./icon";
import EmptyState from "./empty-state";
import { Button, IconButton } from "./button";

const HIDE_AFTER = 3500;

const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const rest = [Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)].map(part => part.toString().padStart(2, "0")).join(":");
    return hours > 0 ? `${hours}:${rest}` : rest;
}

interface StreamingState{
    playing: boolean,
    seekValue: number,
    duration: number
    mute: boolean,
    volume: number
}

const Streaming = () =>{
    const { appState, closeStream, pageState, stream } = useAppContext();
    const { canDownload } = useAccess();

    const [active, setActive] = createSignal(true);
    const [showList, setShowList] = createSignal(false);
    const [failed, setFailed] = createSignal(false);
    const [streamingState, setStreamingState] = createSignal<StreamingState>({ playing: false, seekValue: 0, mute: false, volume: 1, duration: 0 });

    let player: HTMLDivElement | undefined;
    let video: HTMLVideoElement | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const file = () => pageState().params as string;
    const path = () => encodePath(`${appState().directory?.path}/${file()}`);
    const media = () => appState().directory?.files.filter((item)=> !item.isDir && isVideoOrAudio(item.name)) ?? [];

    // the controls only get out of the way of a picture that is moving
    const showControls = () => active() || !streamingState().playing || isAudio(file());

    const onActivity = () => {
        setActive(true);
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => setActive(false), HIDE_AFTER);
    };

    createEffect(on(file, ()=> setFailed(false)));

    onMount(() => {
        window.addEventListener("keydown", onActivity);
        onActivity();
    });
    onCleanup(() => {
        clearTimeout(timeoutId);
        window.removeEventListener("keydown", onActivity);
    });

    const onVideoChange: JSX.EventHandler<HTMLVideoElement, Event> = (event) =>{
        const { paused, muted, volume, duration, currentTime } = event.currentTarget;
        setStreamingState({ playing: !paused, mute: muted, volume, duration: Number.isFinite(duration) ? duration : 0, seekValue: currentTime });
    }

    const togglePlay = () =>{
        if(video!.paused){
            video!.play().catch((error)=> console.error(error));
        }else{
            video!.pause();
        }
    }

    // a touch on the picture brings the controls back, a click plays or pauses
    const onPicture = (event: MouseEvent) =>{
        if((event as PointerEvent).pointerType !== "touch"){
            togglePlay();
        }
    }

    const changeVolume = (volume: number) =>{
        video!.muted = false;
        video!.volume = volume;
    }

    const toggleFullScreen = () =>{
        if(document.fullscreenElement){
            document.exitFullscreen();
        }else if(document.fullscreenEnabled){
            player!.requestFullscreen().catch((error)=> console.error(error));
        }else{
            // iPhones only allow it on the video itself
            (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
        }
    }

    const download = () =>{ window.location.href = `/download${path()}`; }

    const choose = (name: string) =>{
        setShowList(false);
        stream(name);
    }

    const volume = () => streamingState().mute ? 0 : streamingState().volume;
    const progress = () => streamingState().duration > 0 ? (streamingState().seekValue / streamingState().duration) * 100 : 0;

    return (
        <div ref={player} class="player" classList={{ "player-idle": !showControls() }} onPointerMove={onActivity} onPointerDown={onActivity}>
            <video ref={video} class="player-video" autoplay playsinline poster={isAudio(file()) ? "/assets/images/music-poster.png" : undefined} src={`/files${path()}`} 
                onClick={onPicture} onError={()=> setFailed(true)} onPlaying={onVideoChange} onLoadedMetadata={onVideoChange} onVolumeChange={onVideoChange} onPause={onVideoChange} onTimeUpdate={onVideoChange} />
            <Show when={failed()}>
                <div class="player-error">
                    <EmptyState icon="alert" title="This file can't be played here" message="Your browser doesn't support its format.">
                        <Show when={canDownload()}><Button variant="primary" icon="download" onClick={download}>Download</Button></Show>
                    </EmptyState>
                </div>
            </Show>
            <header class="player-header">
                <IconButton icon="arrowLeft" label="Back to files" onClick={closeStream} />
                <h1 title={file()}>{file()}</h1>
                <Show when={canDownload()}><IconButton icon="download" label="Download" onClick={download} /></Show>
                <IconButton icon="list" label="Playlist" onClick={()=> setShowList(true)} />
            </header>
            <Show when={!failed()}>
                <div class="player-controls">
                    <input type="range" class="range player-seek" aria-label="Position" aria-valuetext={formatTime(streamingState().seekValue)} style={{ "--progress": `${progress()}%` }} min={0} max={streamingState().duration || 1} step="any" value={streamingState().seekValue} onInput={(event)=>{ video!.currentTime = event.currentTarget.valueAsNumber; }} />
                    <div class="player-buttons">
                        <IconButton icon={streamingState().playing ? "pause" : "play"} label={streamingState().playing ? "Pause" : "Play"} size={26} onClick={togglePlay} />
                        <span class="player-time">{formatTime(streamingState().seekValue)} / {formatTime(streamingState().duration)}</span>
                        <IconButton icon={streamingState().mute ? "mute" : "volume"} label={streamingState().mute ? "Unmute" : "Mute"} onClick={()=>{ video!.muted = !video!.muted; }} />
                        <input type="range" class="range player-volume" aria-label="Volume" style={{ "--progress": `${volume() * 100}%` }} min={0} max={1} step={0.05} value={volume()} onInput={(event)=> changeVolume(event.currentTarget.valueAsNumber)} />
                        <IconButton icon="fullscreen" label="Full screen" onClick={toggleFullScreen} />
                    </div>
                </div>
            </Show>
            <Panel title="Playlist" show={showList()} close={()=> setShowList(false)}>
                <ul class="rows">
                    <For each={media()}>
                        {(item)=> (
                            <li>
                                <button type="button" class="row row-button" classList={{ "row-active": item.name === file() }} aria-current={item.name === file()} onClick={()=> choose(item.name)}>
                                    <Icon name={isAudio(item.name) ? "music" : "video"} />
                                    <span class="row-text">
                                        <span>{item.name}</span>
                                        <small>{formatBytes(item.size!)}</small>
                                    </span>
                                </button>
                            </li>
                        )}
                    </For>
                </ul>
            </Panel>
        </div>
    );
}

export default Streaming;
