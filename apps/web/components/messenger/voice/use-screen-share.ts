'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** A picture for the model: wide enough to read text, small enough to send quickly. */
const PICTURE_MAX_WIDTH = 1280;
const PICTURE_QUALITY = 0.78;
/** The small copy shown in the call window and its transcript. */
const THUMB_MAX_WIDTH = 240;
const THUMB_QUALITY = 0.7;
/** A screen rarely changes faster than this while we're only ever taking stills. */
const CAPTURE_FRAME_RATE = 5;
const FIRST_FRAME_TIMEOUT_MS = 3_000;

export interface SharedScreen {
  /** "a browser tab", "a window" or "your whole screen", with its title when the browser gives one. */
  readonly label: string;
}

export interface ScreenPicture {
  readonly picture: string;
  readonly thumb: string;
}

const SURFACE_NAME: Record<string, string> = {
  browser: 'a browser tab',
  window: 'a window',
  monitor: 'your whole screen',
};

function describe(track: MediaStreamTrack): string {
  const surface = (track.getSettings() as { displaySurface?: string }).displaySurface ?? '';
  const name = SURFACE_NAME[surface] ?? 'your screen';
  // Browsers give a tab's or window's title as the label; screens and other sources get ids
  // ("screen:1:0", long random tokens), which mean nothing to a person.
  const label = track.label.trim();
  const id = /^(screen|window|web-contents-media-stream):/.test(label) || /^\S{25,}$/.test(label);
  return label && !id ? `${name} · ${label}` : name;
}

function still(video: HTMLVideoElement, maxWidth: number, quality: number): string {
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Sharing a screen with Hikiuke during a call (addons §5.2), the way a video call does it: the
 * browser's own picker, its own "you're sharing" bar, and Stop from either side. Nothing leaves
 * the browser until the agent is asked to look; then one still picture does.
 */
export function useScreenShare() {
  const [shared, setShared] = useState<SharedScreen | null>(null);
  const [supported, setSupported] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setSupported(Boolean(navigator.mediaDevices?.getDisplayMedia));
  }, []);

  const stop = useCallback(() => {
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    video.current = null;
    setShared(null);
  }, []);

  const start = useCallback(async () => {
    const media = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: CAPTURE_FRAME_RATE },
      audio: false,
      // Chrome: let the person pick this tab too, and switch tabs while sharing.
      selfBrowserSurface: 'include',
      surfaceSwitching: 'include',
    } as DisplayMediaStreamOptions);
    const track = media.getVideoTracks()[0];
    if (!track) return;
    // Stopping from the browser's own bar ends it here too.
    track.addEventListener('ended', stop);
    stream.current = media;
    const element = document.createElement('video');
    element.muted = true;
    element.playsInline = true;
    element.srcObject = media;
    await element.play().catch(() => {});
    video.current = element;
    setShared({ label: describe(track) });
  }, [stop]);

  /** One still picture of what's shared, or null when nothing is. */
  const grab = useCallback(async (): Promise<ScreenPicture | null> => {
    const element = video.current;
    if (!element || !stream.current) return null;
    if (element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await new Promise((resolve) => {
        element.addEventListener('loadeddata', resolve, { once: true });
        setTimeout(resolve, FIRST_FRAME_TIMEOUT_MS);
      });
    }
    if (!element.videoWidth) return null;
    return {
      picture: still(element, PICTURE_MAX_WIDTH, PICTURE_QUALITY),
      thumb: still(element, THUMB_MAX_WIDTH, THUMB_QUALITY),
    };
  }, []);

  useEffect(() => stop, [stop]);

  return { supported, shared, start, stop, grab };
}
