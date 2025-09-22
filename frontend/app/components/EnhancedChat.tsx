import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import VoiceRecorderFixed from './VoiceRecorderFixed';
import AudioPlayerFixed from './AudioPlayerFixed';

interface Message {
  id: string;
  content: string;
  sender_id: string;
  sender_name: string;
  timestamp: string;
  message_type: 'text' | 'voice' | 'image' | 'location';
  audio_data?: string;
  audio_duration?: number;
}

interface EnhancedChatProps {
  channel: string;
  token: string;
  user: any;
  colors: any;
  apiUrl: string;
}

const EnhancedChat: React.FC<EnhancedChatProps> = ({
  channel,
  token,
  user,
  colors,
  apiUrl
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    loadMessages();
    
    // Auto-refresh messages every 10 seconds
    const interval = setInterval(loadMessages, 10000);
    return () => clearInterval(interval);
  }, [channel]);

  const loadMessages = async () => {
    try {
      setLoading(true);
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const response = await axios.get(`${apiUrl}/api/messages?channel=${channel}`, config);
      
      if (response.data) {
        setMessages(response.data);
        // Auto-scroll to bottom
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    } catch (error) {
      console.error('❌ Fehler beim Laden der Nachrichten:', error);
    } finally {
      setLoading(false);
    }
  };

  const sendTextMessage = async () => {
    if (!newMessage.trim() || sending) return;

    setSending(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: newMessage.trim(),
        channel: channel,
        message_type: 'text'
      };

      await axios.post(`${apiUrl}/api/messages`, messageData, config);
      
      setNewMessage('');
      setIsTyping(false);
      
      // Reload messages to show the new one
      setTimeout(loadMessages, 500);
      
    } catch (error) {
      console.error('❌ Fehler beim Senden der Nachricht:', error);
      Alert.alert('Fehler', 'Nachricht konnte nicht gesendet werden.');
    } finally {
      setSending(false);
    }
  };

  const sendVoiceMessage = async (audioBase64: string, duration: number) => {
    setSending(true);
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const messageData = {
        content: `🎤 Sprachnachricht (${duration}s)`,
        channel: channel,
        message_type: 'voice',
        audio_data: audioBase64,
        audio_duration: duration
      };

      console.log('📤 Sende Sprachnachricht:', {
        channel,
        duration,
        audioSize: Math.round(audioBase64.length / 1024) + 'KB'
      });

      await axios.post(`${apiUrl}/api/messages`, messageData, config);
      
      Alert.alert('✅ Erfolg', 'Sprachnachricht wurde gesendet!');
      
      // Reload messages to show the new voice message
      setTimeout(loadMessages, 500);
      
    } catch (error) {
      console.error('❌ Fehler beim Senden der Sprachnachricht:', error);
      Alert.alert('Fehler', 'Sprachnachricht konnte nicht gesendet werden.');
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isOwnMessage = item.sender_id === user?.id;
    const messageTime = new Date(item.timestamp).toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit'
    });

    if (item.message_type === 'voice' && item.audio_data) {
      return (
        <View style={[
          styles.messageContainer,
          isOwnMessage ? styles.ownMessage : styles.otherMessage
        ]}>
          <AudioPlayerFixed
            audioBase64={item.audio_data}
            duration={item.audio_duration}
            colors={colors}
            sender={item.sender_name}
            timestamp={item.timestamp}
          />
        </View>
      );
    }

    return (
      <View style={[
        styles.messageContainer,
        isOwnMessage ? styles.ownMessage : styles.otherMessage
      ]}>
        <View style={[
          styles.messageBubble,
          {
            backgroundColor: isOwnMessage ? colors.primary : colors.card,
          }
        ]}>
          {!isOwnMessage && (
            <Text style={[styles.senderName, { color: colors.primary }]}>
              {item.sender_name}
            </Text>
          )}
          <Text style={[
            styles.messageText,
            { color: isOwnMessage ? '#FFFFFF' : colors.text }
          ]}>
            {item.content}
          </Text>
          <Text style={[
            styles.messageTime,
            { color: isOwnMessage ? 'rgba(255,255,255,0.7)' : colors.textMuted }
          ]}>
            {messageTime}
          </Text>
        </View>
      </View>
    );
  };

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="chatbubbles-outline" size={48} color={colors.textMuted} />
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
        Noch keine Nachrichten in diesem Channel
      </Text>
      <Text style={[styles.emptySubtext, { color: colors.textMuted }]}>
        Starte das Gespräch!
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Messages List */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        style={styles.messagesList}
        contentContainerStyle={messages.length === 0 ? styles.emptyList : undefined}
        ListEmptyComponent={renderEmpty}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
        refreshing={loading}
        onRefresh={loadMessages}
      />

      {/* Input Area */}
      <View style={[styles.inputContainer, { backgroundColor: colors.surface }]}>
        <View style={styles.inputRow}>
          <TextInput
            style={[
              styles.textInput,
              {
                backgroundColor: colors.card,
                color: colors.text,
                borderColor: colors.border
              }
            ]}
            value={newMessage}
            onChangeText={(text) => {
              setNewMessage(text);
              setIsTyping(text.length > 0);
            }}
            placeholder="Nachricht eingeben..."
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={500}
          />

          {/* Voice Recorder */}
          <VoiceRecorderFixed
            onAudioRecorded={sendVoiceMessage}
            colors={colors}
            disabled={sending}
          />

          {/* Send Button */}
          <TouchableOpacity
            style={[
              styles.sendButton,
              {
                backgroundColor: newMessage.trim() ? colors.primary : colors.textMuted
              }
            ]}
            onPress={sendTextMessage}
            disabled={!newMessage.trim() || sending}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>

        {/* Typing Indicator */}
        {isTyping && (
          <Text style={[styles.typingIndicator, { color: colors.textMuted }]}>
            {newMessage.length}/500 Zeichen
          </Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  messagesList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  emptyList: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  messageContainer: {
    marginVertical: 4,
  },
  ownMessage: {
    alignItems: 'flex-end',
  },
  otherMessage: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
  },
  senderName: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  messageTime: {
    fontSize: 12,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  inputContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  typingIndicator: {
    fontSize: 12,
    marginTop: 8,
    marginLeft: 16,
  },
});

export default EnhancedChat;