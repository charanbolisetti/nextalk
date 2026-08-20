'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '@/hooks/useSocket';
import { useChatStore } from '@/store/chatStore';

type CallStatus = 'idle' | 'calling' | 'incoming' | 'connected';
type CallKind = 'voice' | 'video';
type Call = { room: any; kind: CallKind; caller?: { userId: string; username: string }; offer?: RTCSessionDescriptionInit };

const iceServers: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  ...(process.env.NEXT_PUBLIC_TURN_URL ? [{
    urls: process.env.NEXT_PUBLIC_TURN_URL,
    username: process.env.NEXT_PUBLIC_TURN_USERNAME,
    credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL,
  }] : []),
];

export default function VoiceCallManager({ onReady }: { onReady: (start: (room: any, kind: CallKind) => void) => void }) {
  const [status, setStatus] = useState<CallStatus>('idle');
  const [call, setCall] = useState<Call | null>(null);
  const [muted, setMuted] = useState(false);
  const [sharingScreen, setSharingScreen] = useState(false);
  const [duration, setDuration] = useState(0);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);

  const stop = useCallback((notify = true) => {
    const roomId = call?.room._id;
    if (notify && roomId) getSocket()?.emit('call:end', { roomId });
    peerRef.current?.close();
    peerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;
    pendingCandidates.current = [];
    if (audioRef.current) audioRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCall(null);
    setMuted(false);
    setSharingScreen(false);
    setDuration(0);
    setStatus('idle');
  }, [call]);

  const createPeer = useCallback((roomId: string, stream: MediaStream, kind: CallKind) => {
    const peer = new RTCPeerConnection({ iceServers });
    peerRef.current = peer;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) getSocket()?.emit('call:ice-candidate', { roomId, candidate: candidate.toJSON() });
    };
    peer.ontrack = ({ streams }) => {
      if (audioRef.current && streams[0]) {
        audioRef.current.srcObject = streams[0];
        audioRef.current.play().catch(() => undefined);
      }
      if (kind === 'video' && remoteVideoRef.current && streams[0]) {
        remoteVideoRef.current.srcObject = streams[0];
        remoteVideoRef.current.play().catch(() => undefined);
      }
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') setStatus('connected');
      if (['failed', 'closed'].includes(peer.connectionState)) stop(false);
    };
    return peer;
  }, [stop]);

  const start = useCallback(async (room: any, kind: CallKind) => {
    if (room.type !== 'direct' || room.members?.length !== 2 || status !== 'idle') return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
      streamRef.current = stream;
      setCall({ room, kind });
      setStatus('calling');
      if (kind === 'video' && localVideoRef.current) localVideoRef.current.srcObject = stream;
      const peer = createPeer(room._id, stream, kind);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      getSocket()?.emit('call:offer', { roomId: room._id, offer, kind });
    } catch {
      stop(false);
      alert(`${kind === 'video' ? 'Camera and microphone' : 'Microphone'} access is required to start this call.`);
    }
  }, [createPeer, status, stop]);

  const accept = useCallback(async () => {
    if (!call?.offer) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.kind === 'video' });
      streamRef.current = stream;
      if (call.kind === 'video' && localVideoRef.current) localVideoRef.current.srcObject = stream;
      const peer = createPeer(call.room._id, stream, call.kind);
      await peer.setRemoteDescription(call.offer);
      for (const candidate of pendingCandidates.current) await peer.addIceCandidate(candidate);
      pendingCandidates.current = [];
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      getSocket()?.emit('call:answer', { roomId: call.room._id, answer });
      setStatus('connected');
    } catch {
      stop(false);
      alert(`${call.kind === 'video' ? 'Camera and microphone' : 'Microphone'} access is required to answer this call.`);
    }
  }, [call, createPeer, stop]);

  const stopScreenShare = useCallback(async () => {
    const cameraTrack = streamRef.current?.getVideoTracks()[0];
    const videoSender = peerRef.current?.getSenders().find((sender) => sender.track?.kind === 'video');
    if (cameraTrack && videoSender) await videoSender.replaceTrack(cameraTrack);
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;
    if (localVideoRef.current && streamRef.current) localVideoRef.current.srcObject = streamRef.current;
    setSharingScreen(false);
  }, []);

  const shareScreen = useCallback(async () => {
    if (call?.kind !== 'video' || !peerRef.current) return;
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = screenStream.getVideoTracks()[0];
      const videoSender = peerRef.current.getSenders().find((sender) => sender.track?.kind === 'video');
      if (!screenTrack || !videoSender) {
        screenStream.getTracks().forEach((track) => track.stop());
        return;
      }
      screenStreamRef.current = screenStream;
      await videoSender.replaceTrack(screenTrack);
      if (localVideoRef.current) localVideoRef.current.srcObject = screenStream;
      screenTrack.onended = () => { stopScreenShare().catch(() => undefined); };
      setSharingScreen(true);
    } catch (error: any) {
      if (error?.name !== 'NotAllowedError') alert('Unable to share your screen.');
    }
  }, [call?.kind, stopScreenShare]);

  useEffect(() => { onReady(start); }, [onReady, start]);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = window.setInterval(() => setDuration((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const findRoom = (roomId: string) => useChatStore.getState().rooms.find((r: any) => r._id === roomId);
    const onOffer = ({ roomId, offer, caller, kind = 'voice' }: any) => {
      const room = findRoom(roomId);
      if (room && status === 'idle') {
        setCall({ room, caller, offer, kind }); setStatus('incoming');
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(`Incoming ${kind} call`, { body: `${caller.username} is calling you` });
      }
      else socket.emit('call:reject', { roomId });
    };
    const onAnswer = async ({ answer }: any) => { if (peerRef.current) await peerRef.current.setRemoteDescription(answer); };
    const onCandidate = async ({ candidate }: any) => {
      if (peerRef.current?.remoteDescription) await peerRef.current.addIceCandidate(candidate);
      else pendingCandidates.current.push(candidate);
    };
    const onEnd = () => stop(false);
    socket.on('call:offer', onOffer); socket.on('call:answer', onAnswer); socket.on('call:ice-candidate', onCandidate);
    socket.on('call:end', onEnd); socket.on('call:reject', onEnd); socket.on('disconnect', onEnd);
    return () => { socket.off('call:offer', onOffer); socket.off('call:answer', onAnswer); socket.off('call:ice-candidate', onCandidate); socket.off('call:end', onEnd); socket.off('call:reject', onEnd); socket.off('disconnect', onEnd); };
  }, [status, stop]);

  const otherName = call?.caller?.username || call?.room.name;
  if (status === 'idle') return null;
  return <>
    <audio ref={audioRef} autoPlay />
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-900/90 p-5" role="dialog" aria-modal="true" aria-label={`${call?.kind === 'video' ? 'Video' : 'Voice'} call`}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-dark-800 border border-dark-600 p-7 text-center shadow-2xl">
        {call?.kind === 'video' && status !== 'incoming' && <div className="relative mb-5 aspect-video overflow-hidden rounded-xl bg-black"><video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" /><video ref={localVideoRef} autoPlay muted playsInline className="absolute bottom-3 right-3 h-24 w-32 rounded-lg border border-white/30 object-cover bg-dark-700" /></div>}
        <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-primary-500 flex items-center justify-center text-2xl">☎</div>
        <h2 className="text-lg font-semibold text-white">{otherName}</h2>
        <p className="mt-1 text-sm text-gray-400">{status === 'incoming' ? `Incoming ${call?.kind} call` : status === 'calling' ? 'Calling…' : `${call?.kind === 'video' ? 'Video' : 'Voice'} call · ${String(Math.floor(duration / 60)).padStart(2, '0')}:{String(duration % 60).padStart(2, '0')}`}</p>
        <div className="mt-7 flex justify-center gap-4">
          {status === 'incoming' && <button onClick={accept} className="rounded-full bg-green-500 px-5 py-3 text-sm font-semibold text-white">Answer</button>}
          {status === 'connected' && <button onClick={() => { const track = streamRef.current?.getAudioTracks()[0]; if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); } }} className="rounded-full bg-dark-600 px-4 py-3 text-sm text-white">{muted ? 'Unmute' : 'Mute'}</button>}
          {status === 'connected' && call?.kind === 'video' && <button onClick={() => { const track = streamRef.current?.getVideoTracks()[0]; if (track) track.enabled = !track.enabled; }} className="rounded-full bg-dark-600 px-4 py-3 text-sm text-white">Camera</button>}
          {status === 'connected' && call?.kind === 'video' && <button onClick={() => sharingScreen ? stopScreenShare() : shareScreen()} className="rounded-full bg-dark-600 px-4 py-3 text-sm text-white">{sharingScreen ? 'Stop sharing' : 'Share screen'}</button>}
          <button onClick={() => stop(true)} className="rounded-full bg-red-500 px-5 py-3 text-sm font-semibold text-white">{status === 'incoming' ? 'Decline' : 'End call'}</button>
        </div>
      </div>
    </div>
  </>;
}
