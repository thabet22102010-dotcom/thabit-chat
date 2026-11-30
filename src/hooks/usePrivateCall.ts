import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  endPrivateCall,
  markPrivateCallMissed,
  refreshPrivateCallHeartbeat,
  safeDisplayName,
  safePhotoURL,
} from '../lib/chatService';
import { closeNativeCallNotifications } from '../lib/fcm';
import type { RemotePeerMedia } from './useVoiceChannel';
import {
  APP_LIMITS,
} from '../config/limits';
import {
  DEFAULT_AUDIO_SETTINGS,
  VALIDATION_LIMITS,
  type AudioSettings,
  type PrivateCall,
  type UserProfile,
  type VoiceParticipant,
} from '../types/chat';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

function generateShortId(prefix: string, length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}_${out}`;
}

interface PeerState {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  boostGain: GainNode | null;
  boostSource: MediaStreamAudioSourceNode | null;
  audioSender: RTCRtpSender | null;
  cameraSender: RTCRtpSender | null;
  screenSender: RTCRtpSender | null;
  signalUnsub: Unsubscribe;
  candidatesUnsub: Unsubscribe | null;
  pendingCandidates: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  currentCallId: string | null;
  lastOfferSdp: string | null;
  lastAnswerSdp: string | null;
  processedCandidateIds: Set<string>;
}

interface VoiceSignalDoc {
  id: string;
  callerId: string;
  calleeId: string;
  callId: string;
  offer?: { type: 'offer'; sdp: string };
  answer?: { type: 'answer'; sdp: string };
}

interface IceCandidateDoc {
  id: string;
  senderId: string;
  callId: string;
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
}

export function usePrivateCall(
  user: User | null,
  userProfile?: UserProfile | null,
  peerVolumes: Record<string, number> = {},
  audioSettings: AudioSettings = DEFAULT_AUDIO_SETTINGS
) {
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [activeCallMeta, setActiveCallMeta] = useState<PrivateCall | null>(null);
  const [joiningCallId, setJoiningCallId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteMediaMap, setRemoteMediaMap] = useState<Record<string, RemotePeerMedia>>({});
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [invitedProfiles, setInvitedProfiles] = useState<Record<string, UserProfile>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeCallIdRef = useRef<string | null>(null);
  const userProfileRef = useRef<UserProfile | null | undefined>(userProfile);
  const peerVolumesRef = useRef<Record<string, number>>(peerVolumes);
  const audioSettingsRef = useRef<AudioSettings>(audioSettings);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const localCameraStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const cameraFacingModeRef = useRef<'user' | 'environment'>('user');
  const peersRef = useRef<Map<string, PeerState>>(new Map());
  const callDocUnsubRef = useRef<Unsubscribe | null>(null);
  const participantsUnsubRef = useRef<Unsubscribe | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analysersRef = useRef<
    Map<
      string,
      { analyser: AnalyserNode; source: MediaStreamAudioSourceNode; data: Uint8Array<ArrayBuffer> }
    >
  >(new Map());
  const speakingTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const lastLocalSpeakingRef = useRef(false);
  const lastLocalSpeechAtRef = useRef(0);
  const isMutedRef = useRef(false);
  const isDeafenedRef = useRef(false);
  const wasMutedBeforeDeafenRef = useRef(false);
  const hasSeenSelfRef = useRef(false);
  const hadRemoteParticipantRef = useRef(false);
  const participantsRef = useRef<VoiceParticipant[]>([]);
  const activeCallMetaRef = useRef<PrivateCall | null>(null);
  const soundboardAudioRef = useRef<HTMLAudioElement | null>(null);
  const fetchedProfileUidsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  useEffect(() => {
    peerVolumesRef.current = peerVolumes;
    const effectiveDeafened = isDeafenedRef.current;
    peersRef.current.forEach((peer, peerUid) => {
      const vol = peerVolumes[peerUid] ?? 100;
      peer.audioEl.volume = Math.max(0, Math.min(1, vol / 100));
      if (peer.boostGain) {
        peer.boostGain.gain.value = effectiveDeafened || vol <= 100 ? 0 : (vol - 100) / 100;
      }
    });
  }, [peerVolumes]);

  useEffect(() => {
    const prev = audioSettingsRef.current;
    audioSettingsRef.current = audioSettings;
    if (!activeCallIdRef.current || !localAudioStreamRef.current || !user) return;
    if (
      prev.noiseSuppression === audioSettings.noiseSuppression &&
      prev.micDeviceId === audioSettings.micDeviceId
    ) {
      return;
    }

    const deviceChanged = prev.micDeviceId !== audioSettings.micDeviceId;
    const currentTrack = localAudioStreamRef.current.getAudioTracks()[0];

    const replaceMicStream = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: audioSettings.noiseSuppression,
            autoGainControl: true,
            ...(audioSettings.micDeviceId ? { deviceId: { ideal: audioSettings.micDeviceId } } : {}),
          },
        });
        const nextTrack = nextStream.getAudioTracks()[0];
        if (!nextTrack) {
          nextStream.getTracks().forEach((t) => t.stop());
          return;
        }
        nextTrack.enabled = !(isMutedRef.current || isDeafenedRef.current);

        const oldStream = localAudioStreamRef.current;
        localAudioStreamRef.current = nextStream;
        peersRef.current.forEach((peer) => {
          peer.audioSender?.replaceTrack(nextTrack).catch(() => {});
        });
        oldStream?.getTracks().forEach((t) => t.stop());
      } catch {
        // Keep current stream
      }
    };

    if (!deviceChanged && currentTrack && typeof currentTrack.applyConstraints === 'function') {
      currentTrack
        .applyConstraints({
          echoCancellation: true,
          noiseSuppression: audioSettings.noiseSuppression,
          autoGainControl: true,
        })
        .catch(() => {
          replaceMicStream();
        });
    } else {
      replaceMicStream();
    }
  }, [audioSettings.noiseSuppression, audioSettings.micDeviceId, user]);

  // Resolve public display profiles for invited UIDs (so waiting invitees show name + avatar)
  useEffect(() => {
    if (!activeCallMeta || !user) return;
    const missing = activeCallMeta.invitedUids.filter(
      (uid) => uid !== user.uid && !fetchedProfileUidsRef.current.has(uid)
    );
    if (missing.length === 0) return;

    missing.forEach((uid) => fetchedProfileUidsRef.current.add(uid));
    Promise.all(
      missing.map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, 'users', uid));
          if (snap.exists()) {
            return [uid, snap.data() as UserProfile] as const;
          }
        } catch {
          // Ignore single profile read error
        }
        return null;
      })
    ).then((entries) => {
      const valid = entries.filter((e): e is readonly [string, UserProfile] => e !== null);
      if (valid.length === 0) return;
      setInvitedProfiles((prev) => {
        const next = { ...prev };
        valid.forEach(([uid, prof]) => {
          next[uid] = prof;
        });
        return next;
      });
    });
  }, [activeCallMeta, user]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const syncAudioHardwareState = useCallback(() => {
    const effectiveMuted = isMutedRef.current || isDeafenedRef.current;
    const effectiveDeafened = isDeafenedRef.current;

    localAudioStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !effectiveMuted;
    });

    peersRef.current.forEach((peer, peerUid) => {
      const vol = peerVolumesRef.current[peerUid] ?? 100;
      peer.audioEl.muted = effectiveDeafened;
      peer.audioEl.volume = Math.max(0, Math.min(1, vol / 100));
      if (peer.boostGain) {
        peer.boostGain.gain.value = effectiveDeafened || vol <= 100 ? 0 : (vol - 100) / 100;
      }
    });
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const attachAudioAnalyser = useCallback(
    (uid: string, stream: MediaStream) => {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        const prev = analysersRef.current.get(uid);
        if (prev) {
          try {
            prev.source.disconnect();
          } catch {
            // Ignore
          }
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);

        const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        analysersRef.current.set(uid, { analyser, source, data });
      } catch {
        // Ignore
      }
    },
    [ensureAudioContext]
  );

  const detachAudioAnalyser = useCallback((uid: string) => {
    const entry = analysersRef.current.get(uid);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {
        // Ignore
      }
      analysersRef.current.delete(uid);
    }
  }, []);

  const closePeer = useCallback(
    (peerUid: string) => {
      const peer = peersRef.current.get(peerUid);
      if (!peer) return;
      try {
        peer.signalUnsub();
      } catch {
        // Ignore
      }
      if (peer.candidatesUnsub) {
        try {
          peer.candidatesUnsub();
        } catch {
          // Ignore
        }
      }
      try {
        peer.boostSource?.disconnect();
        peer.boostGain?.disconnect();
      } catch {
        // Ignore
      }
      try {
        peer.pc.close();
      } catch {
        // Ignore
      }
      try {
        peer.audioEl.srcObject = null;
        peer.audioEl.remove();
      } catch {
        // Ignore
      }
      detachAudioAnalyser(peerUid);
      peersRef.current.delete(peerUid);
      setSpeakingMap((prev) => {
        if (!prev[peerUid]) return prev;
        const next = { ...prev };
        delete next[peerUid];
        return next;
      });
      setRemoteMediaMap((prev) => {
        if (!prev[peerUid]) return prev;
        const next = { ...prev };
        delete next[peerUid];
        return next;
      });
    },
    [detachAudioAnalyser]
  );

  const stopCameraTracks = useCallback(() => {
    if (localCameraStreamRef.current) {
      localCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      localCameraStreamRef.current = null;
    }
    setLocalCameraStream(null);
    setIsCameraOn(false);
    peersRef.current.forEach((peer) => {
      peer.cameraSender?.replaceTrack(null).catch(() => {});
    });
  }, []);

  const stopScreenTracks = useCallback(() => {
    if (localScreenStreamRef.current) {
      localScreenStreamRef.current.getTracks().forEach((t) => t.stop());
      localScreenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setIsScreenSharing(false);
    peersRef.current.forEach((peer) => {
      peer.screenSender?.replaceTrack(null).catch(() => {});
    });
  }, []);

  const cleanupLocalResources = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearInterval(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (heartbeatTimerRef.current !== null) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (callDocUnsubRef.current) {
      callDocUnsubRef.current();
      callDocUnsubRef.current = null;
    }
    if (participantsUnsubRef.current) {
      participantsUnsubRef.current();
      participantsUnsubRef.current = null;
    }
    if (soundboardAudioRef.current) {
      try {
        soundboardAudioRef.current.pause();
        soundboardAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      soundboardAudioRef.current = null;
    }

    Array.from(peersRef.current.keys()).forEach((peerUid) => closePeer(peerUid));

    if (user) {
      detachAudioAnalyser(user.uid);
    }

    stopCameraTracks();
    stopScreenTracks();

    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((track) => track.stop());
      localAudioStreamRef.current = null;
    }

    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    lastLocalSpeakingRef.current = false;
    hasSeenSelfRef.current = false;
    hadRemoteParticipantRef.current = false;
    participantsRef.current = [];
    activeCallMetaRef.current = null;
    fetchedProfileUidsRef.current.clear();
    setActiveCallMeta(null);
    setParticipants([]);
    setSpeakingMap({});
    setRemoteMediaMap({});
    setInvitedProfiles({});
    setIsMuted(false);
    setIsDeafened(false);
    isMutedRef.current = false;
    isDeafenedRef.current = false;
    wasMutedBeforeDeafenRef.current = false;
  }, [closePeer, detachAudioAnalyser, stopCameraTracks, stopScreenTracks, user]);

  const leaveCall = useCallback(async () => {
    const currentId = activeCallIdRef.current;
    const currentMeta = activeCallMetaRef.current;
    const otherParticipants = participantsRef.current.filter((p) => p.uid !== user?.uid);
    const hadRemote = hadRemoteParticipantRef.current;

    activeCallIdRef.current = null;
    setActiveCallId(null);
    cleanupLocalResources();

    if (currentId) {
      closeNativeCallNotifications(currentId).catch(() => {});
    }

    if (currentId && user) {
      try {
        await deleteDoc(doc(db, 'privateCalls', currentId, 'participants', user.uid));
      } catch {
        // Ignore cleanup failure if call deleted or left
      }

      if (otherParticipants.length === 0 && (!currentMeta || currentMeta.status === 'active')) {
        if (!hadRemote) {
          await markPrivateCallMissed({ callId: currentId });
        } else {
          await endPrivateCall({ callId: currentId });
        }
      }
    }
  }, [cleanupLocalResources, user]);

  const endCallForAll = useCallback(async () => {
    const currentId = activeCallIdRef.current;
    await leaveCall();
    if (currentId) {
      try {
        await endPrivateCall({ callId: currentId });
      } catch {
        // Ignore
      }
    }
  }, [leaveCall]);

  const setupPeerConnection = useCallback(
    (callId: string, currentUser: User, peerUid: string) => {
      if (peersRef.current.has(peerUid) || !localAudioStreamRef.current) return;

      const isCaller = currentUser.uid < peerUid;
      const roomId = [currentUser.uid, peerUid].sort().join('__');
      const signalPath = `privateCalls/${callId}/signals/${roomId}`;
      const signalRef = doc(db, 'privateCalls', callId, 'signals', roomId);
      const candidatesCol = collection(db, 'privateCalls', callId, 'signals', roomId, 'candidates');

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      const initialVol = peerVolumesRef.current[peerUid] ?? 100;
      audioEl.muted = isDeafenedRef.current;
      audioEl.volume = Math.max(0, Math.min(1, initialVol / 100));

      const state: PeerState = {
        pc,
        audioEl,
        boostGain: null,
        boostSource: null,
        audioSender: null,
        cameraSender: null,
        screenSender: null,
        signalUnsub: () => {},
        candidatesUnsub: null,
        pendingCandidates: [],
        remoteDescSet: false,
        currentCallId: null,
        lastOfferSdp: null,
        lastAnswerSdp: null,
        processedCandidateIds: new Set(),
      };

      peersRef.current.set(peerUid, state);

      const syncTransceiverSenders = () => {
        const transceivers = pc.getTransceivers();
        const audioT = transceivers.find(
          (t) => t.receiver.track.kind === 'audio' || t.sender.track?.kind === 'audio'
        );
        const videoTs = transceivers.filter(
          (t) => t.receiver.track.kind === 'video' || t.sender.track?.kind === 'video'
        );
        if (audioT) state.audioSender = audioT.sender;
        if (videoTs[0]) state.cameraSender = videoTs[0].sender;
        if (videoTs[1]) state.screenSender = videoTs[1].sender;
      };

      const bindRemoteVideoTracks = () => {
        const videoTs = pc.getTransceivers().filter((t) => t.receiver.track.kind === 'video');
        const camTrack = videoTs[0]?.receiver.track ?? null;
        const screenTrack = videoTs[1]?.receiver.track ?? null;

        setRemoteMediaMap((prev) => ({
          ...prev,
          [peerUid]: {
            cameraStream: camTrack ? new MediaStream([camTrack]) : null,
            screenStream: screenTrack ? new MediaStream([screenTrack]) : null,
          },
        }));
      };

      pc.ontrack = (event) => {
        if (event.track.kind === 'audio') {
          const remoteAudioStream = event.streams[0] || new MediaStream([event.track]);
          const vol = peerVolumesRef.current[peerUid] ?? 100;
          const deaf = isDeafenedRef.current;
          audioEl.srcObject = remoteAudioStream;
          audioEl.muted = deaf;
          audioEl.volume = Math.max(0, Math.min(1, vol / 100));
          audioEl.play().catch(() => {});

          const ctx = ensureAudioContext();
          if (ctx) {
            try {
              state.boostSource?.disconnect();
              state.boostGain?.disconnect();
              const boostSource = ctx.createMediaStreamSource(remoteAudioStream);
              const boostGain = ctx.createGain();
              boostGain.gain.value = deaf || vol <= 100 ? 0 : (vol - 100) / 100;
              boostSource.connect(boostGain);
              boostGain.connect(ctx.destination);
              state.boostSource = boostSource;
              state.boostGain = boostGain;
            } catch {
              // Ignore boost failure
            }
          }

          attachAudioAnalyser(peerUid, remoteAudioStream);
        } else if (event.track.kind === 'video') {
          bindRemoteVideoTracks();
        }
      };

      pc.onicecandidate = async (event) => {
        if (!event.candidate || !state.currentCallId) return;
        const candId = generateShortId('ice', 10);
        const candPath = `${signalPath}/candidates/${candId}`;
        try {
          await setDoc(doc(candidatesCol, candId), {
            id: candId,
            senderId: currentUser.uid,
            callId: state.currentCallId,
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid ?? '',
            sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, candPath);
        }
      };

      const attachCandidatesListener = (sigCallId: string) => {
        if (state.candidatesUnsub) {
          state.candidatesUnsub();
          state.candidatesUnsub = null;
        }
        const q = query(candidatesCol, where('senderId', '==', peerUid));
        state.candidatesUnsub = onSnapshot(
          q,
          (snapshot) => {
            snapshot.docChanges().forEach((change) => {
              if (change.type !== 'added') return;
              const data = change.doc.data() as IceCandidateDoc;
              if (data.callId !== sigCallId) return;
              if (state.processedCandidateIds.has(data.id)) return;
              state.processedCandidateIds.add(data.id);

              const iceInit: RTCIceCandidateInit = {
                candidate: data.candidate,
                sdpMid: data.sdpMid || null,
                sdpMLineIndex: data.sdpMLineIndex,
              };

              if (state.remoteDescSet) {
                pc.addIceCandidate(new RTCIceCandidate(iceInit)).catch(() => {});
              } else {
                state.pendingCandidates.push(iceInit);
              }
            });
          },
          (err) => {
            if (activeCallIdRef.current === callId) {
              handleFirestoreError(err, OperationType.LIST, `${signalPath}/candidates`);
            }
          }
        );
      };

      const flushPendingCandidates = async () => {
        const queued = state.pendingCandidates.splice(0);
        for (const c of queued) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          } catch {
            // Ignore transient candidate error
          }
        }
      };

      if (isCaller) {
        const sigCallId = generateShortId('pseg', 8);
        state.currentCallId = sigCallId;

        const micTrack = localAudioStreamRef.current.getAudioTracks()[0];
        if (micTrack) {
          state.audioSender = pc.addTrack(micTrack, localAudioStreamRef.current);
        } else {
          state.audioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        }

        const camTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
        state.cameraSender = camTransceiver.sender;
        const localCamTrack = localCameraStreamRef.current?.getVideoTracks()[0] ?? null;
        if (localCamTrack) {
          camTransceiver.sender.replaceTrack(localCamTrack).catch(() => {});
        }

        const screenTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
        state.screenSender = screenTransceiver.sender;
        const localScreenTrack = localScreenStreamRef.current?.getVideoTracks()[0] ?? null;
        if (localScreenTrack) {
          screenTransceiver.sender.replaceTrack(localScreenTrack).catch(() => {});
        }

        (async () => {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (!offer.sdp) return;

            await setDoc(signalRef, {
              id: roomId,
              callerId: currentUser.uid,
              calleeId: peerUid,
              callId: sigCallId,
              offer: { type: 'offer', sdp: offer.sdp },
              updatedAt: serverTimestamp(),
            });

            attachCandidatesListener(sigCallId);

            state.signalUnsub = onSnapshot(
              signalRef,
              async (snap) => {
                if (!snap.exists()) return;
                const data = snap.data() as VoiceSignalDoc;
                if (data.callId !== sigCallId || !data.answer?.sdp) return;
                if (state.lastAnswerSdp === data.answer.sdp) return;
                state.lastAnswerSdp = data.answer.sdp;

                try {
                  await pc.setRemoteDescription(
                    new RTCSessionDescription({ type: 'answer', sdp: data.answer.sdp })
                  );
                  state.remoteDescSet = true;
                  bindRemoteVideoTracks();
                  await flushPendingCandidates();
                } catch {
                  // Ignore
                }
              },
              (err) => {
                if (activeCallIdRef.current === callId) {
                  handleFirestoreError(err, OperationType.GET, signalPath);
                }
              }
            );
          } catch (err) {
            if (activeCallIdRef.current === callId) {
              handleFirestoreError(err, OperationType.WRITE, signalPath);
            }
          }
        })();
      } else {
        state.signalUnsub = onSnapshot(
          signalRef,
          async (snap) => {
            if (!snap.exists()) return;
            const data = snap.data() as VoiceSignalDoc;
            if (!data.offer?.sdp || data.calleeId !== currentUser.uid) return;
            if (state.lastOfferSdp === data.offer.sdp) return;

            state.lastOfferSdp = data.offer.sdp;
            state.currentCallId = data.callId;
            state.remoteDescSet = false;
            state.pendingCandidates = [];

            try {
              attachCandidatesListener(data.callId);
              await pc.setRemoteDescription(
                new RTCSessionDescription({ type: 'offer', sdp: data.offer.sdp })
              );
              state.remoteDescSet = true;

              const transceivers = pc.getTransceivers();
              const audioT = transceivers.find((t) => t.receiver.track.kind === 'audio');
              const videoTs = transceivers.filter((t) => t.receiver.track.kind === 'video');

              if (audioT) {
                audioT.direction = 'sendrecv';
                const micTrack = localAudioStreamRef.current?.getAudioTracks()[0] ?? null;
                if (micTrack) await audioT.sender.replaceTrack(micTrack);
              }
              if (videoTs[0]) {
                videoTs[0].direction = 'sendrecv';
                const camTrack = localCameraStreamRef.current?.getVideoTracks()[0] ?? null;
                if (camTrack) await videoTs[0].sender.replaceTrack(camTrack);
              }
              if (videoTs[1]) {
                videoTs[1].direction = 'sendrecv';
                const screenTrack = localScreenStreamRef.current?.getVideoTracks()[0] ?? null;
                if (screenTrack) await videoTs[1].sender.replaceTrack(screenTrack);
              }

              syncTransceiverSenders();
              bindRemoteVideoTracks();
              await flushPendingCandidates();

              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (!answer.sdp) return;

              await updateDoc(signalRef, {
                answer: { type: 'answer', sdp: answer.sdp },
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              if (activeCallIdRef.current === callId) {
                handleFirestoreError(err, OperationType.UPDATE, signalPath);
              }
            }
          },
          (err) => {
            if (activeCallIdRef.current === callId) {
              handleFirestoreError(err, OperationType.GET, signalPath);
            }
          }
        );
      }
    },
    [attachAudioAnalyser, ensureAudioContext]
  );

  const joinCall = useCallback(
    async (callId: string): Promise<boolean> => {
      if (!user) return false;
      setErrorMessage(null);
      if (activeCallIdRef.current === callId) return true;

      setJoiningCallId(callId);
      try {
        if (activeCallIdRef.current) {
          await leaveCall();
        }

        const callRef = doc(db, 'privateCalls', callId);
        const callSnap = await getDoc(callRef);
        if (!callSnap.exists()) {
          setErrorMessage('لم يتم العثور على هذه المكالمة.');
          return false;
        }
        const callData = callSnap.data() as PrivateCall;
        if (callData.status !== 'active') {
          setErrorMessage(
            callData.status === 'declined'
              ? 'تم رفض هذه المكالمة بالفعل.'
              : 'انتهت هذه المكالمة بالفعل.'
          );
          return false;
        }
        if (!callData.invitedUids.includes(user.uid)) {
          setErrorMessage('ليس لديك إذن للانضمام إلى هذه المكالمة.');
          return false;
        }

        const participantsCol = collection(db, 'privateCalls', callId, 'participants');
        const currentSnap = await getDocs(participantsCol);
        const alreadyIn = currentSnap.docs.some((d) => d.id === user.uid);
        if (!alreadyIn && currentSnap.size >= VALIDATION_LIMITS.MAX_PRIVATE_CALL_PARTICIPANTS) {
          setErrorMessage('المكالمة وصلت للحد الأقصى للمشاركين (8 أشخاص).');
          return false;
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setErrorMessage('المتصفح لا يدعم الوصول إلى المايكروفون.');
          return false;
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: audioSettingsRef.current.noiseSuppression,
              autoGainControl: true,
              ...(audioSettingsRef.current.micDeviceId
                ? { deviceId: { ideal: audioSettingsRef.current.micDeviceId } }
                : {}),
            },
          });
        } catch (err) {
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setErrorMessage('لم يتم العثور على مايكروفون متصل بالجهاز.');
          } else {
            setErrorMessage('يرجى السماح بالوصول إلى المايكروفون لبدء المكالمة.');
          }
          return false;
        }

        localAudioStreamRef.current = stream;
        isMutedRef.current = false;
        isDeafenedRef.current = false;
        wasMutedBeforeDeafenRef.current = false;
        hasSeenSelfRef.current = false;
        hadRemoteParticipantRef.current = currentSnap.docs.some((d) => d.id !== user.uid);

        setIsMuted(false);
        setIsDeafened(false);
        syncAudioHardwareState();

        const displayName = safeDisplayName(user, userProfileRef.current);
        const photoURL = safePhotoURL(user, userProfileRef.current);
        const myParticipantRef = doc(participantsCol, user.uid);

        try {
          await setDoc(myParticipantRef, {
            uid: user.uid,
            displayName,
            photoURL,
            isMuted: false,
            isDeafened: false,
            isSpeaking: false,
            isCameraOn: false,
            isScreenSharing: false,
            joinedAt: serverTimestamp(),
          });
        } catch (err) {
          stream.getTracks().forEach((t) => t.stop());
          localAudioStreamRef.current = null;
          handleFirestoreError(err, OperationType.CREATE, `privateCalls/${callId}/participants/${user.uid}`);
          return false;
        }

        activeCallIdRef.current = callId;
        activeCallMetaRef.current = callData;
        setActiveCallId(callId);
        setActiveCallMeta(callData);
        attachAudioAnalyser(user.uid, stream);
        closeNativeCallNotifications(callId).catch(() => {});

        // Refresh call updatedAt immediately & periodically so recipients verify caller is live
        refreshPrivateCallHeartbeat({ callId });
        heartbeatTimerRef.current = window.setInterval(() => {
          if (activeCallIdRef.current !== callId) return;
          const sorted = participantsRef.current
            .map((p) => p.uid)
            .sort();
          if (sorted.length === 0 || sorted[0] === user.uid || activeCallMetaRef.current?.creatorId === user.uid) {
            refreshPrivateCallHeartbeat({ callId });
          }
        }, APP_LIMITS.CALL_HEARTBEAT_INTERVAL_MS);

        callDocUnsubRef.current = onSnapshot(
          callRef,
          (snap) => {
            if (!snap.exists()) {
              leaveCall();
              return;
            }
            const nextCall = snap.data() as PrivateCall;
            activeCallMetaRef.current = nextCall;
            if (
              nextCall.status === 'ended' ||
              nextCall.status === 'declined' ||
              nextCall.status === 'missed'
            ) {
              setErrorMessage(
                nextCall.status === 'declined'
                  ? 'تم رفض المكالمة من الطرف الآخر.'
                  : nextCall.status === 'missed'
                  ? 'انتهت محاولة الاتصال دون رد.'
                  : 'تم إنهاء المكالمة.'
              );
              leaveCall();
              return;
            }
            setActiveCallMeta(nextCall);
          },
          () => {
            leaveCall();
          }
        );

        speakingTimerRef.current = window.setInterval(() => {
          const nextMap: Record<string, boolean> = {};
          const now = Date.now();
          const localBlocked = isMutedRef.current || isDeafenedRef.current;
          const remoteBlocked = isDeafenedRef.current;

          analysersRef.current.forEach((entry, uid) => {
            if (uid === user.uid && localBlocked) {
              nextMap[uid] = false;
              return;
            }
            if (uid !== user.uid && remoteBlocked) {
              nextMap[uid] = false;
              return;
            }
            entry.analyser.getByteFrequencyData(entry.data);
            let sum = 0;
            for (let i = 0; i < entry.data.length; i++) {
              sum += entry.data[i];
            }
            nextMap[uid] = sum / entry.data.length > 14;
          });

          const localNow = Boolean(nextMap[user.uid]);
          if (localNow) lastLocalSpeechAtRef.current = now;
          const debouncedLocal =
            !localBlocked && (localNow || now - lastLocalSpeechAtRef.current < 380);
          nextMap[user.uid] = debouncedLocal;

          setSpeakingMap(nextMap);

          if (debouncedLocal !== lastLocalSpeakingRef.current && activeCallIdRef.current) {
            lastLocalSpeakingRef.current = debouncedLocal;
            updateDoc(myParticipantRef, { isSpeaking: debouncedLocal }).catch(() => {});
          }
        }, 120);

        participantsUnsubRef.current = onSnapshot(
          participantsCol,
          (snapshot) => {
            const list = snapshot.docs.map((d) => d.data() as VoiceParticipant);
            participantsRef.current = list;
            if (list.some((p) => p.uid !== user.uid)) {
              hadRemoteParticipantRef.current = true;
            }

            const selfPresent = list.some((p) => p.uid === user.uid);
            if (selfPresent) {
              hasSeenSelfRef.current = true;
            } else if (hasSeenSelfRef.current && activeCallIdRef.current === callId) {
              leaveCall();
              return;
            }

            setParticipants(list);

            const activeUids = new Set(list.map((p) => p.uid));
            Array.from(peersRef.current.keys()).forEach((peerUid) => {
              if (!activeUids.has(peerUid)) {
                closePeer(peerUid);
              }
            });

            list.forEach((p) => {
              if (p.uid !== user.uid && !peersRef.current.has(p.uid)) {
                setupPeerConnection(callId, user, p.uid);
              }
            });
          },
          (err) => {
            if (activeCallIdRef.current === callId) {
              handleFirestoreError(err, OperationType.LIST, `privateCalls/${callId}/participants`);
            }
          }
        );

        return true;
      } finally {
        setJoiningCallId(null);
      }
    },
    [attachAudioAnalyser, closePeer, leaveCall, setupPeerConnection, syncAudioHardwareState, user]
  );

  const toggleMute = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !user) return;

    if (isDeafenedRef.current) {
      isDeafenedRef.current = false;
      setIsDeafened(false);
    }

    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    syncAudioHardwareState();

    try {
      await updateDoc(doc(db, 'privateCalls', callId, 'participants', user.uid), {
        isMuted: nextMuted,
        isDeafened: isDeafenedRef.current,
        ...(nextMuted ? { isSpeaking: false } : {}),
      });
    } catch {
      // Ignore
    }
  }, [syncAudioHardwareState, user]);

  const toggleDeafen = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !user) return;

    const nextDeafened = !isDeafenedRef.current;
    if (nextDeafened) {
      wasMutedBeforeDeafenRef.current = isMutedRef.current;
      isDeafenedRef.current = true;
      isMutedRef.current = true;
      setIsDeafened(true);
      setIsMuted(true);
    } else {
      isDeafenedRef.current = false;
      const restoredMuted = wasMutedBeforeDeafenRef.current;
      isMutedRef.current = restoredMuted;
      setIsDeafened(false);
      setIsMuted(restoredMuted);
    }

    syncAudioHardwareState();

    try {
      await updateDoc(doc(db, 'privateCalls', callId, 'participants', user.uid), {
        isDeafened: isDeafenedRef.current,
        isMuted: isMutedRef.current,
        ...(isDeafenedRef.current || isMutedRef.current ? { isSpeaking: false } : {}),
      });
    } catch {
      // Ignore
    }
  }, [syncAudioHardwareState, user]);

  const toggleCamera = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !user) return;
    const myParticipantRef = doc(db, 'privateCalls', callId, 'participants', user.uid);

    if (localCameraStreamRef.current) {
      stopCameraTracks();
      await updateDoc(myParticipantRef, { isCameraOn: false }).catch(() => {});
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('المتصفح لا يدعم تشغيل الكاميرا.');
      return;
    }

    let camStream: MediaStream;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: cameraFacingModeRef.current,
        },
        audio: false,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMessage('لم يتم العثور على كاميرا متصلة بالجهاز.');
      } else {
        setErrorMessage('يرجى السماح بالوصول إلى الكاميرا من إعدادات المتصفح.');
      }
      return;
    }

    const camTrack = camStream.getVideoTracks()[0];
    if (!camTrack) {
      camStream.getTracks().forEach((t) => t.stop());
      setErrorMessage('تعذّر تشغيل الكاميرا.');
      return;
    }

    camTrack.onended = () => {
      stopCameraTracks();
      if (activeCallIdRef.current) {
        updateDoc(myParticipantRef, { isCameraOn: false }).catch(() => {});
      }
    };

    localCameraStreamRef.current = camStream;
    setLocalCameraStream(camStream);
    setIsCameraOn(true);

    peersRef.current.forEach((peer) => {
      peer.cameraSender?.replaceTrack(camTrack).catch(() => {});
    });

    await updateDoc(myParticipantRef, { isCameraOn: true }).catch(() => {});
  }, [stopCameraTracks, user]);

  const switchCamera = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !user || !localCameraStreamRef.current) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    const nextMode: 'user' | 'environment' =
      cameraFacingModeRef.current === 'user' ? 'environment' : 'user';
    localCameraStreamRef.current.getTracks().forEach((t) => t.stop());

    let nextStream: MediaStream | null = null;
    try {
      nextStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { exact: nextMode } },
        audio: false,
      });
    } catch {
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: nextMode },
          audio: false,
        });
      } catch {
        setErrorMessage('لا تتوفر كاميرا أخرى للتبديل على هذا الجهاز.');
        try {
          nextStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: cameraFacingModeRef.current },
            audio: false,
          });
        } catch {
          stopCameraTracks();
          return;
        }
      }
    }

    if (!nextStream) return;
    const camTrack = nextStream.getVideoTracks()[0];
    if (!camTrack) {
      nextStream.getTracks().forEach((t) => t.stop());
      return;
    }

    const myParticipantRef = doc(db, 'privateCalls', callId, 'participants', user.uid);
    camTrack.onended = () => {
      stopCameraTracks();
      if (activeCallIdRef.current) {
        updateDoc(myParticipantRef, { isCameraOn: false }).catch(() => {});
      }
    };

    cameraFacingModeRef.current = nextMode;
    setCameraFacingMode(nextMode);
    localCameraStreamRef.current = nextStream;
    setLocalCameraStream(nextStream);

    peersRef.current.forEach((peer) => {
      peer.cameraSender?.replaceTrack(camTrack).catch(() => {});
    });
  }, [stopCameraTracks, user]);

  const toggleScreenShare = useCallback(async () => {
    const callId = activeCallIdRef.current;
    if (!callId || !user) return;
    const myParticipantRef = doc(db, 'privateCalls', callId, 'participants', user.uid);

    if (localScreenStreamRef.current) {
      stopScreenTracks();
      await updateDoc(myParticipantRef, { isScreenSharing: false }).catch(() => {});
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage('المتصفح أو التطبيق الحالي لا يدعم مشاركة الشاشة على هذا الجهاز.');
      return;
    }

    let screenStream: MediaStream;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'OverconstrainedError' || name === 'TypeError') {
        try {
          screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
        } catch (fallbackErr) {
          const fbName = fallbackErr instanceof Error ? fallbackErr.name : '';
          if (fbName !== 'AbortError') {
            setErrorMessage('تم إلغاء مشاركة الشاشة أو رفض الإذن من المتصفح.');
          }
          return;
        }
      } else {
        if (name !== 'AbortError') {
          setErrorMessage('تم إلغاء مشاركة الشاشة أو رفض الإذن من المتصفح.');
        }
        return;
      }
    }

    const screenTrack = screenStream.getVideoTracks()[0];
    if (!screenTrack) {
      screenStream.getTracks().forEach((t) => t.stop());
      return;
    }

    screenTrack.onended = () => {
      stopScreenTracks();
      if (activeCallIdRef.current) {
        updateDoc(myParticipantRef, { isScreenSharing: false }).catch(() => {});
      }
    };

    localScreenStreamRef.current = screenStream;
    setLocalScreenStream(screenStream);
    setIsScreenSharing(true);

    peersRef.current.forEach((peer) => {
      peer.screenSender?.replaceTrack(screenTrack).catch(() => {});
    });

    await updateDoc(myParticipantRef, { isScreenSharing: true }).catch(() => {});
  }, [stopScreenTracks, user]);

  const playSoundInCall = useCallback(
    async (audioDataUrl: string) => {
      if (soundboardAudioRef.current) {
        try {
          soundboardAudioRef.current.pause();
          soundboardAudioRef.current.src = '';
        } catch {
          // Ignore
        }
      }

      const audio = new Audio(audioDataUrl);
      soundboardAudioRef.current = audio;
      audio.muted = isDeafenedRef.current;
      audio.volume = 0.85;

      const ctx = ensureAudioContext();
      const rawMicTrack = localAudioStreamRef.current?.getAudioTracks()[0] ?? null;

      if (ctx && activeCallIdRef.current && peersRef.current.size > 0) {
        try {
          const dest = ctx.createMediaStreamDestination();
          if (rawMicTrack && localAudioStreamRef.current) {
            const micSource = ctx.createMediaStreamSource(localAudioStreamRef.current);
            micSource.connect(dest);
          }

          const resp = await fetch(audioDataUrl);
          const buf = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf);
          const clipSource = ctx.createBufferSource();
          clipSource.buffer = decoded;
          clipSource.connect(dest);

          const mixedTrack = dest.stream.getAudioTracks()[0];
          if (mixedTrack) {
            peersRef.current.forEach((peer) => {
              peer.audioSender?.replaceTrack(mixedTrack).catch(() => {});
            });
          }

          clipSource.onended = () => {
            if (rawMicTrack) {
              peersRef.current.forEach((peer) => {
                peer.audioSender?.replaceTrack(rawMicTrack).catch(() => {});
              });
            }
          };

          clipSource.start(0);
          audio.play().catch(() => {});
          return;
        } catch {
          // Fallback to local playback
        }
      }

      audio.play().catch(() => {});
    },
    [ensureAudioContext]
  );

  useEffect(() => {
    if (!user && activeCallIdRef.current) {
      leaveCall();
    }
  }, [user, leaveCall]);

  useEffect(() => {
    const handlePageHide = () => {
      const currentId = activeCallIdRef.current;
      if (currentId && user) {
        const otherParticipants = participantsRef.current.filter((p) => p.uid !== user.uid);
        const hadRemote = hadRemoteParticipantRef.current;
        deleteDoc(doc(db, 'privateCalls', currentId, 'participants', user.uid)).catch(() => {});
        if (otherParticipants.length === 0) {
          updateDoc(doc(db, 'privateCalls', currentId), {
            status: hadRemote ? 'ended' : 'missed',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      leaveCall();
    };
  }, [leaveCall, user]);

  return {
    activeCallId,
    activeCallMeta,
    joiningCallId,
    isMuted,
    isDeafened,
    isCameraOn,
    cameraFacingMode,
    isScreenSharing,
    localCameraStream,
    localScreenStream,
    remoteMediaMap,
    speakingMap,
    participants,
    invitedProfiles,
    errorMessage,
    clearError,
    joinCall,
    leaveCall,
    endCallForAll,
    toggleMute,
    toggleDeafen,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    playSoundInCall,
  };
}
