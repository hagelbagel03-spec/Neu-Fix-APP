import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Try to import expo-audio first, fallback to expo-av
let Audio: any;
let FileSystem: any;

try {
  // Try new expo-audio first
  const { AudioPlayer } = require('expo-audio');
  Audio = { 
    Sound: AudioPlayer,
    setAudioModeAsync: AudioPlayer.setAudioModeAsync
  };
  console.log('✅ Using expo-audio for playback');
} catch (error) {
  try {
    // Fallback to expo-av
    Audio = require('expo-av').Audio;
    console.log('✅ Using expo-av for playback (fallback)');
  } catch (avError) {
    console.error('❌ Neither expo-audio nor expo-av available');
    Audio = null;
  }
}

try {
  FileSystem = require('expo-file-system');
} catch (error) {
  console.error('❌ expo-file-system not available');
  FileSystem = null;
}

interface AudioPlayerProps {
  audioBase64: string;
  duration?: number;
  colors: any;
  sender: string;
  timestamp: string;
}

const AudioPlayerFixed: React.FC<AudioPlayerProps> = ({ 
  audioBase64, 
  duration = 0, 
  colors,
  sender,
  timestamp
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(duration * 1000); // Convert to milliseconds
  const soundRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      // Cleanup beim Unmount
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  const formatTime = (milliseconds: number): string => {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  // Check if audio libraries are available
  if (!Audio || !FileSystem) {
    return (
      <View style={[styles.container, { backgroundColor: colors.card }]}>
        {/* Header mit Sender-Info */}
        <View style={styles.header}>
          <Ionicons name="mic-off" size={16} color={colors.textMuted} />
          <Text style={[styles.senderText, { color: colors.text }]}>
            {sender}
          </Text>
          <Text style={[styles.timestampText, { color: colors.textMuted }]}>
            {new Date(timestamp).toLocaleTimeString('de-DE', { 
              hour: '2-digit', 
              minute: '2-digit' 
            })}
          </Text>
        </View>
        
        <View style={styles.playerContainer}>
          <Text style={[styles.errorText, { color: colors.textMuted }]}>
            🎤 Sprachnachricht (Wiedergabe nicht verfügbar)
          </Text>
        </View>
      </View>
    );
  }

  const playAudio = async () => {
    try {
      setIsLoading(true);
      console.log('🔊 Starte Audio-Wiedergabe...');

      // Falls bereits eine Audiodatei geladen ist, diese zuerst entladen
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }

      // Audio-Modus für Wiedergabe setzen
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      // Base64 Audio in temporäre Datei schreiben
      const audioUri = `${FileSystem.documentDirectory}temp_audio_${Date.now()}.m4a`;
      await FileSystem.writeAsStringAsync(audioUri, audioBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      console.log('📁 Temporäre Audio-Datei erstellt:', audioUri);

      // Sound laden
      const { sound } = await Audio.Sound.createAsync(
        { uri: audioUri },
        { shouldPlay: false }
      );

      soundRef.current = sound;

      // Status-Updates abonnieren
      sound.setOnPlaybackStatusUpdate((status: any) => {
        if (status.isLoaded) {
          setPlaybackPosition(status.positionMillis || 0);
          
          if (!playbackDuration && status.durationMillis) {
            setPlaybackDuration(status.durationMillis);
          }

          if (status.didJustFinish) {
            setIsPlaying(false);
            setPlaybackPosition(0);
          }
        }
      });

      // Wiedergabe starten
      await sound.playAsync();
      setIsPlaying(true);
      setIsLoading(false);

      console.log('✅ Audio-Wiedergabe gestartet');

    } catch (error) {
      console.error('❌ Fehler bei Audio-Wiedergabe:', error);
      setIsLoading(false);
      setIsPlaying(false);
    }
  };

  const pauseAudio = async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.pauseAsync();
        setIsPlaying(false);
        console.log('⏸️ Audio-Wiedergabe pausiert');
      }
    } catch (error) {
      console.error('❌ Fehler beim Pausieren:', error);
    }
  };

  const stopAudio = async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
      
      setIsPlaying(false);
      setPlaybackPosition(0);
      
      console.log('⏹️ Audio-Wiedergabe gestoppt');
    } catch (error) {
      console.error('❌ Fehler beim Stoppen:', error);
    }
  };

  const togglePlayback = () => {
    if (isLoading) return;
    
    if (isPlaying) {
      pauseAudio();
    } else if (soundRef.current) {
      // Fortsetzen wenn bereits geladen
      soundRef.current.playAsync();
      setIsPlaying(true);
    } else {
      // Neu laden und abspielen
      playAudio();
    }
  };

  const getProgressPercentage = (): number => {
    if (!playbackDuration || playbackDuration === 0) return 0;
    return (playbackPosition / playbackDuration) * 100;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      {/* Header mit Sender-Info */}
      <View style={styles.header}>
        <Ionicons name="mic" size={16} color={colors.primary} />
        <Text style={[styles.senderText, { color: colors.text }]}>
          {sender}
        </Text>
        <Text style={[styles.timestampText, { color: colors.textMuted }]}>
          {new Date(timestamp).toLocaleTimeString('de-DE', { 
            hour: '2-digit', 
            minute: '2-digit' 
          })}
        </Text>
      </View>

      {/* Player Controls */}
      <View style={styles.playerContainer}>
        <TouchableOpacity 
          style={[styles.playButton, { backgroundColor: colors.primary }]}
          onPress={togglePlayback}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons 
              name={isPlaying ? "pause" : "play"} 
              size={20} 
              color="#FFFFFF" 
            />
          )}
        </TouchableOpacity>

        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <View 
              style={[
                styles.progressFill, 
                { 
                  backgroundColor: colors.primary,
                  width: `${getProgressPercentage()}%`
                }
              ]} 
            />
          </View>
          
          <View style={styles.timeContainer}>
            <Text style={[styles.timeText, { color: colors.textSecondary }]}>
              {formatTime(playbackPosition)}
            </Text>
            <Text style={[styles.timeText, { color: colors.textMuted }]}>
              {formatTime(playbackDuration)}
            </Text>
          </View>
        </View>

        {/* Stop Button */}
        {(isPlaying || playbackPosition > 0) && (
          <TouchableOpacity 
            style={[styles.stopButton, { backgroundColor: colors.textMuted }]}
            onPress={stopAudio}
          >
            <Ionicons name="stop" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 12,
    marginVertical: 4,
    marginHorizontal: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  senderText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
    flex: 1,
  },
  timestampText: {
    fontSize: 12,
    fontWeight: '400',
  },
  playerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  progressContainer: {
    flex: 1,
    marginRight: 8,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  stopButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 14,
    fontStyle: 'italic',
  },
});

export default AudioPlayerFixed;