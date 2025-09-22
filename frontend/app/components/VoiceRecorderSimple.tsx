import React, { useState } from 'react';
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

interface VoiceRecorderSimpleProps {
  onAudioRecorded: (audioBase64: string, duration: number) => void;
  colors: any;
  disabled?: boolean;
}

const VoiceRecorderSimple: React.FC<VoiceRecorderSimpleProps> = ({ 
  onAudioRecorded, 
  colors, 
  disabled = false 
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Simulierte Sprachaufnahme (ohne expo-av dependency)
  const startRecording = async () => {
    try {
      console.log('🎤 Simuliere Sprachaufnahme...');
      
      // Berechtigungen simulieren
      if (Platform.OS !== 'web') {
        Alert.alert(
          'Mikrofonberechtigung',
          'Diese Funktion würde normalerweise Mikrofon-Berechtigung anfordern.',
          [
            { text: 'Verweigern', style: 'cancel' },
            { text: 'Erlauben', onPress: () => continueRecording() }
          ]
        );
      } else {
        continueRecording();
      }
    } catch (error) {
      console.error('❌ Fehler beim Starten der Aufnahme:', error);
      Alert.alert('Fehler', 'Sprachaufnahme konnte nicht gestartet werden.');
    }
  };

  const continueRecording = () => {
    setIsRecording(true);
    setRecordingTime(0);

    // Timer für Aufnahmedauer simulieren
    const timer = setInterval(() => {
      setRecordingTime(prev => {
        if (prev >= 30) { // Max 30 Sekunden
          stopRecording();
          return prev;
        }
        return prev + 1;
      });
    }, 1000);

    // Timer in einer Ref speichern würde hier normalerweise passieren
    console.log('✅ Simulierte Sprachaufnahme gestartet');
  };

  const stopRecording = async () => {
    try {
      console.log('🛑 Stoppe simulierte Sprachaufnahme...');
      setIsProcessing(true);
      setIsRecording(false);

      // Simuliere Verarbeitung
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Simuliere Base64 Audio-Daten
      const mockAudioBase64 = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+TgumEbBj2b3PLPby0GK4DN8+COGQM';

      console.log('✅ Simulierte Sprachaufnahme verarbeitet');
      console.log('📏 Audio-Länge:', recordingTime, 'Sekunden');

      // Callback mit simulierten Audio-Daten aufrufen
      onAudioRecorded(mockAudioBase64, recordingTime);
      
    } catch (error) {
      console.error('❌ Fehler beim Stoppen der Aufnahme:', error);
      Alert.alert('Fehler', 'Sprachaufnahme konnte nicht gespeichert werden.');
    } finally {
      setIsProcessing(false);
      setRecordingTime(0);
    }
  };

  const cancelRecording = () => {
    console.log('❌ Sprachaufnahme abgebrochen');
    setIsRecording(false);
    setRecordingTime(0);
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
          <Ionicons name="close" size={16} color="#FFFFFF" />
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
          <Ionicons name="stop" size={20} color="#FFFFFF" />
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
      <Ionicons name="mic" size={20} color="#FFFFFF" />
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
    width: 28,
    height: 28,
    borderRadius: 14,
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
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  recordingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  stopButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
});

export default VoiceRecorderSimple;