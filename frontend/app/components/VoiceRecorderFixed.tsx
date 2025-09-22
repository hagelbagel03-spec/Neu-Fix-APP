import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Try to import expo-audio first, fallback to expo-av
let Audio: any;
let FileSystem: any;

try {
  // Try new expo-audio first
  const { AudioRecorder, AudioPlayer } = require('expo-audio');
  Audio = { 
    Recording: AudioRecorder,
    requestPermissionsAsync: AudioRecorder.requestPermissionsAsync,
    setAudioModeAsync: AudioPlayer.setAudioModeAsync,
    RECORDING_OPTION_ANDROID_OUTPUT_FORMAT_MPEG_4: 'mp4',
    RECORDING_OPTION_ANDROID_AUDIO_ENCODER_AAC: 'aac',
    RECORDING_OPTION_IOS_OUTPUT_FORMAT_MPEG4AAC: 'mp4a',
    RECORDING_OPTION_IOS_AUDIO_QUALITY_MEDIUM: 'medium'
  };
  console.log('✅ Using expo-audio');
} catch (error) {
  try {
    // Fallback to expo-av
    Audio = require('expo-av').Audio;
    console.log('✅ Using expo-av (fallback)');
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

interface VoiceRecorderProps {
  onAudioRecorded: (audioBase64: string, duration: number) => void;
  colors: any;
  disabled?: boolean;
}

const VoiceRecorderFixed: React.FC<VoiceRecorderProps> = ({ 
  onAudioRecorded, 
  colors, 
  disabled = false 
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Check if audio libraries are available
  if (!Audio || !FileSystem) {
    return (
      <TouchableOpacity 
        style={[styles.recordButton, { backgroundColor: colors.textMuted }]}
        onPress={() => Alert.alert('Nicht verfügbar', 'Sprachaufnahme nicht unterstützt')}
        disabled={true}
      >
        <Ionicons name="mic-off" size={24} color="#FFFFFF" />
      </TouchableOpacity>
    );
  }

  const startRecording = async () => {
    try {
      console.log('🎤 Starte Sprachaufnahme...');
      
      // Berechtigungen anfordern (nur auf mobilen Geräten)
      if (Platform.OS !== 'web') {
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Berechtigung erforderlich',
            'Diese App benötigt Mikrofon-Berechtigung für Sprachnachrichten.'
          );
          return;
        }
      }

      // Audio-Modus für Aufnahme konfigurieren
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      // Aufnahme-Konfiguration
      const recordingOptions = {
        android: {
          extension: '.m4a',
          outputFormat: Audio.RECORDING_OPTION_ANDROID_OUTPUT_FORMAT_MPEG_4,
          audioEncoder: Audio.RECORDING_OPTION_ANDROID_AUDIO_ENCODER_AAC,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
        },
        ios: {
          extension: '.m4a',
          outputFormat: Audio.RECORDING_OPTION_IOS_OUTPUT_FORMAT_MPEG4AAC,
          audioQuality: Audio.RECORDING_OPTION_IOS_AUDIO_QUALITY_MEDIUM,
          sampleRate: 44100,
          numberOfChannels: 2,
          bitRate: 128000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: 'audio/webm',
          bitsPerSecond: 128000,
        },
      };

      // Neue Aufnahme starten
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(recordingOptions);
      recordingRef.current = recording;

      await recording.startAsync();
      setIsRecording(true);
      setRecordingTime(0);

      // Timer für Aufnahmedauer starten
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

      console.log('✅ Sprachaufnahme gestartet');
      
    } catch (error) {
      console.error('❌ Fehler beim Starten der Aufnahme:', error);
      Alert.alert('Fehler', 'Sprachaufnahme konnte nicht gestartet werden.');
    }
  };

  const stopRecording = async () => {
    try {
      console.log('🛑 Stoppe Sprachaufnahme...');
      setIsProcessing(true);

      if (!recordingRef.current) {
        throw new Error('Keine aktive Aufnahme gefunden');
      }

      // Timer stoppen
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      // Aufnahme stoppen
      await recordingRef.current.stopAndUnloadAsync();
      
      // Audio zurück auf Wiedergabe-Modus setzen
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });

      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      setIsRecording(false);

      if (uri) {
        console.log('📁 Aufnahme gespeichert in:', uri);
        
        // Aufnahme in Base64 konvertieren
        const base64Audio = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        // Aufräumen - temporäre Datei löschen
        try {
          await FileSystem.deleteAsync(uri);
        } catch (deleteError) {
          console.warn('⚠️ Temporäre Datei konnte nicht gelöscht werden:', deleteError);
        }

        console.log('✅ Sprachaufnahme erfolgreich verarbeitet');
        console.log('📏 Audio-Länge:', recordingTime, 'Sekunden');
        console.log('📦 Base64-Größe:', Math.round(base64Audio.length / 1024), 'KB');

        // Callback mit Audio-Daten aufrufen
        onAudioRecorded(base64Audio, recordingTime);
        
      } else {
        throw new Error('Aufnahme-URI ist ungültig');
      }

    } catch (error) {
      console.error('❌ Fehler beim Stoppen der Aufnahme:', error);
      Alert.alert('Fehler', 'Sprachaufnahme konnte nicht gespeichert werden.');
      
      // Cleanup bei Fehler
      if (recordingRef.current) {
        try {
          await recordingRef.current.stopAndUnloadAsync();
          recordingRef.current = null;
        } catch (cleanupError) {
          console.error('❌ Cleanup-Fehler:', cleanupError);
        }
      }
      
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    } finally {
      setIsProcessing(false);
      setRecordingTime(0);
    }
  };

  const cancelRecording = async () => {
    try {
      console.log('❌ Sprachaufnahme abgebrochen');
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      if (recordingRef.current) {
        await recordingRef.current.stopAndUnloadAsync();
        recordingRef.current = null;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });

      setIsRecording(false);
      setRecordingTime(0);
      
    } catch (error) {
      console.error('❌ Fehler beim Abbrechen der Aufnahme:', error);
    }
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (isProcessing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.card }]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[styles.processingText, { color: colors.textSecondary }]}>
          Verarbeite Audio...
        </Text>
      </View>
    );
  }

  if (isRecording) {
    return (
      <View style={[styles.recordingContainer, { backgroundColor: colors.error + '20' }]}>
        <TouchableOpacity 
          style={[styles.cancelButton, { backgroundColor: colors.textMuted }]}
          onPress={cancelRecording}
        >
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.recordingInfo}>
          <View style={styles.recordingIndicator}>
            <View style={[styles.recordingDot, { backgroundColor: colors.error }]} />
            <Text style={[styles.recordingText, { color: colors.text }]}>
              Aufnahme läuft...
            </Text>
          </View>
          <Text style={[styles.timeText, { color: colors.textSecondary }]}>
            {formatTime(recordingTime)}
          </Text>
        </View>

        <TouchableOpacity 
          style={[styles.stopButton, { backgroundColor: colors.error }]}
          onPress={stopRecording}
        >
          <Ionicons name="stop" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TouchableOpacity 
      style={[
        styles.recordButton, 
        { backgroundColor: colors.primary },
        disabled && { backgroundColor: colors.textMuted }
      ]}
      onPress={startRecording}
      disabled={disabled}
    >
      <Ionicons name="mic" size={24} color="#FFFFFF" />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginHorizontal: 4,
  },
  processingText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
  },
  recordingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginHorizontal: 4,
    borderWidth: 2,
    borderColor: '#FF4444',
  },
  cancelButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordingInfo: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 12,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  recordingText: {
    fontSize: 14,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  stopButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
});

export default VoiceRecorderFixed;