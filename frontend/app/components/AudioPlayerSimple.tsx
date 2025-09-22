import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface AudioPlayerSimpleProps {
  audioBase64: string;
  duration?: number;
  colors: any;
  sender: string;
  timestamp: string;
}

const AudioPlayerSimple: React.FC<AudioPlayerSimpleProps> = ({ 
  audioBase64, 
  duration = 0, 
  colors,
  sender,
  timestamp
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration] = useState(duration * 1000); // Convert to milliseconds

  const formatTime = (milliseconds: number): string => {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const togglePlayback = () => {
    if (isPlaying) {
      // Simuliere Pause
      setIsPlaying(false);
      console.log('⏸️ Audio-Wiedergabe pausiert (simuliert)');
      Alert.alert('Audio Player', 'Wiedergabe pausiert (Demo-Modus)');
    } else {
      // Simuliere Play
      setIsPlaying(true);
      console.log('▶️ Audio-Wiedergabe gestartet (simuliert)');
      Alert.alert('Audio Player', 'Wiedergabe gestartet (Demo-Modus)\n\nIn der echten App würde hier die Sprachnachricht abgespielt werden.');
      
      // Simuliere Wiedergabe-Fortschritt
      const playbackTimer = setInterval(() => {
        setPlaybackPosition(prev => {
          const newPos = prev + 1000; // 1 Sekunde
          if (newPos >= playbackDuration) {
            clearInterval(playbackTimer);
            setIsPlaying(false);
            setPlaybackPosition(0);
            return 0;
          }
          return newPos;
        });
      }, 1000);
    }
  };

  const stopAudio = () => {
    setIsPlaying(false);
    setPlaybackPosition(0);
    console.log('⏹️ Audio-Wiedergabe gestoppt (simuliert)');
  };

  const getProgressPercentage = (): number => {
    if (!playbackDuration || playbackDuration === 0) return 0;
    return (playbackPosition / playbackDuration) * 100;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      {/* Header mit Sender-Info */}
      <View style={styles.header}>
        <Ionicons name="mic" size={14} color={colors.primary} />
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
        >
          <Ionicons 
            name={isPlaying ? "pause" : "play"} 
            size={16} 
            color="#FFFFFF" 
          />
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
            <Ionicons name="stop" size={12} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      {/* Demo Notice */}
      <Text style={[styles.demoText, { color: colors.textMuted }]}>
        Demo: Sprachnachricht ({duration}s)
      </Text>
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
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
    flex: 1,
  },
  timestampText: {
    fontSize: 10,
    fontWeight: '400',
  },
  playerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  playButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  progressContainer: {
    flex: 1,
    marginRight: 8,
  },
  progressTrack: {
    height: 3,
    borderRadius: 1.5,
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 1.5,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 10,
    fontWeight: '500',
  },
  stopButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoText: {
    fontSize: 9,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 4,
  },
});

export default AudioPlayerSimple;