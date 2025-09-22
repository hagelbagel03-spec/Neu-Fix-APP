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
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import VoiceRecorderSimple from './VoiceRecorderSimple';
import AudioPlayerSimple from './AudioPlayerSimple';

interface Message {
  id: string;
  content: string;
  sender_id: string;
  sender_name: string;
  timestamp: string;
  message_type: 'text' | 'voice' | 'image' | 'location';
  audio_data?: string;
  audio_duration?: number;
  channel: string;
}

interface Channel {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  created_at: string;
  members: string[];
  type: 'public' | 'private';
}

interface RealTimeChatSystemProps {
  user: any;
  token: string;
  colors: any;
  apiUrl: string;
}

const RealTimeChatSystem: React.FC<RealTimeChatSystemProps> = ({
  user,
  token,
  colors,
  apiUrl
}) => {
  // States
  const [messages, setMessages] = useState<Message[]>([]);
  const [channelMessages, setChannelMessages] = useState<{[key: string]: Message[]}>({});
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeChannel, setActiveChannel] = useState<string>('allgemein');
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [showEditChannelModal, setShowEditChannelModal] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDescription, setNewChannelDescription] = useState('');
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  
  // Refs
  const flatListRef = useRef<FlatList>(null);
  const socketRef = useRef<any>(null);

  // Initialize Socket.IO connection
  useEffect(() => {
    initializeSocket();
    loadChannels();
    
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  // Load messages when channel changes
  useEffect(() => {
    if (activeChannel) {
      // Zeige sofort gecachte Nachrichten für den Channel
      const cachedMessages = channelMessages[activeChannel] || [];
      setMessages(cachedMessages);
      
      // Lade neue Nachrichten für den Channel
      loadMessages(activeChannel);
      joinChannel(activeChannel);
    }
  }, [activeChannel]);

  // Update messages when channelMessages cache changes
  useEffect(() => {
    if (activeChannel && channelMessages[activeChannel]) {
      setMessages(channelMessages[activeChannel]);
    }
  }, [channelMessages, activeChannel]);

  const initializeSocket = () => {
    try {
      // Hier würde normalerweise Socket.IO initialisiert werden
      // Für jetzt simulieren wir Real-time mit Polling
      const interval = setInterval(() => {
        if (activeChannel) {
          loadMessages(activeChannel, true); // Silent reload für aktuellen Channel
        }
      }, 2000);

      return () => clearInterval(interval);
    } catch (error) {
      console.error('❌ Socket.IO Fehler:', error);
    }
  };

  const loadChannels = async () => {
    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log('📥 Lade Channels vom Server...');
      
      // Lade Channels vom Server
      try {
        const response = await axios.get(`${apiUrl}/api/channels`, config);
        if (response.data && response.data.length > 0) {
          console.log(`✅ ${response.data.length} Channels vom Server geladen`);
          setChannels(response.data);
          return;
        }
      } catch (serverError) {
        console.warn('⚠️ Channels vom Server laden fehlgeschlagen, verwende Standard-Channels:', serverError);
      }

      // Fallback: Erstelle Standard-Channels falls Server-Request fehlschlägt
      const defaultChannels: Channel[] = [
        {
          id: 'allgemein',
          name: 'Allgemein',
          description: 'Allgemeine Diskussionen',
          created_by: 'system',
          created_at: new Date().toISOString(),
          members: [],
          type: 'public'
        },
        {
          id: 'einsatz',
          name: 'Einsatz',
          description: 'Einsatz-Koordination',
          created_by: 'system',
          created_at: new Date().toISOString(),
          members: [],
          type: 'public'
        },
        {
          id: 'notfall',
          name: 'Notfall',
          description: 'Notfall-Kommunikation',
          created_by: 'system',
          created_at: new Date().toISOString(),
          members: [],
          type: 'public'
        }
      ];

      setChannels(defaultChannels);
      console.log('✅ Standard-Channels geladen');
      
    } catch (error) {
      console.error('❌ Fehler beim Laden der Channels:', error);
    }
  };

  const loadMessages = async (channelId: string, silent = false) => {
    try {
      if (!silent) setLoading(true);
      
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      console.log(`📥 Lade Nachrichten für Channel: ${channelId}`);
      const response = await axios.get(`${apiUrl}/api/messages?channel=${channelId}`, config);
      
      if (response.data) {
        // Sortiere Nachrichten nach Zeitstempel (älteste zuerst, neueste unten)
        const sortedMessages = response.data.sort((a: Message, b: Message) => 
          new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
        
        console.log(`✅ ${sortedMessages.length} Nachrichten geladen für Channel: ${channelId}`);
        
        // Cache Messages für diesen Channel
        setChannelMessages(prev => ({
          ...prev,
          [channelId]: sortedMessages
        }));
        
        // Setze Messages nur wenn es der aktive Channel ist
        if (channelId === activeChannel) {
          setMessages(sortedMessages);
          
          // Auto-scroll nach unten zu neuen Nachrichten
          setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
          }, 100);
        }
      }
    } catch (error) {
      console.error(`❌ Fehler beim Laden der Nachrichten für Channel ${channelId}:`, error);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const joinChannel = (channelId: string) => {
    console.log(`🔗 Channel beigetreten: ${channelId}`);
    // Hier würde Socket.IO room join implementiert werden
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
        channel: activeChannel,
        message_type: 'text'
      };

      console.log(`📤 Sende Text-Nachricht an Channel: ${activeChannel}`);
      await axios.post(`${apiUrl}/api/messages`, messageData, config);
      
      setNewMessage('');
      
      // Nachrichten für den aktuellen Channel neu laden
      setTimeout(() => loadMessages(activeChannel), 500);
      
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
        channel: activeChannel,
        message_type: 'voice',
        audio_data: audioBase64,
        audio_duration: duration
      };

      console.log(`📤 Sende Sprachnachricht an Channel: ${activeChannel}`);
      await axios.post(`${apiUrl}/api/messages`, messageData, config);
      
      Alert.alert('✅ Erfolg', 'Sprachnachricht wurde gesendet!');
      
      // Nachrichten für den aktuellen Channel neu laden
      setTimeout(() => loadMessages(activeChannel), 500);
      
    } catch (error) {
      console.error('❌ Fehler beim Senden der Sprachnachricht:', error);
      Alert.alert('Fehler', 'Sprachnachricht konnte nicht gesendet werden.');
    } finally {
      setSending(false);
    }
  };

  const editChannel = async () => {
    if (!editingChannel || !newChannelName.trim()) {
      Alert.alert('Fehler', 'Channel-Name ist erforderlich.');
      return;
    }

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const updateData = {
        name: newChannelName.trim(),
        description: newChannelDescription.trim() || editingChannel.description,
        type: editingChannel.type
      };

      await axios.put(`${apiUrl}/api/channels/${editingChannel.id}`, updateData, config);

      // Update local channels
      setChannels(prev => prev.map(ch => 
        ch.id === editingChannel.id 
          ? { ...ch, name: updateData.name, description: updateData.description }
          : ch
      ));

      setShowEditChannelModal(false);
      setEditingChannel(null);
      setNewChannelName('');
      setNewChannelDescription('');
      
      Alert.alert('✅ Erfolg', `Channel "${updateData.name}" wurde aktualisiert!`);
      
    } catch (error: any) {
      console.error('❌ Fehler beim Bearbeiten des Channels:', error);
      const errorMsg = error.response?.data?.detail || 'Channel konnte nicht bearbeitet werden.';
      Alert.alert('Fehler', errorMsg);
    }
  };

  const deleteChannel = async (channel: Channel) => {
    Alert.alert(
      'Channel löschen',
      `Möchten Sie den Channel "${channel.name}" wirklich löschen?\n\nAlle Nachrichten in diesem Channel werden ebenfalls gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        { 
          text: 'Löschen', 
          style: 'destructive',
          onPress: async () => {
            try {
              const config = token ? {
                headers: { Authorization: `Bearer ${token}` }
              } : {};

              await axios.delete(`${apiUrl}/api/channels/${channel.id}`, config);

              // Remove from local channels
              setChannels(prev => prev.filter(ch => ch.id !== channel.id));

              // Switch to default channel if current channel was deleted
              if (activeChannel === channel.id) {
                setActiveChannel('allgemein');
              }
              
              Alert.alert('✅ Erfolg', `Channel "${channel.name}" wurde gelöscht.`);
              
            } catch (error: any) {
              console.error('❌ Fehler beim Löschen des Channels:', error);
              const errorMsg = error.response?.data?.detail || 'Channel konnte nicht gelöscht werden.';
              Alert.alert('Fehler', errorMsg);
            }
          }
        }
      ]
    );
  };

  const openEditChannel = (channel: Channel) => {
    setEditingChannel(channel);
    setNewChannelName(channel.name);
    setNewChannelDescription(channel.description || '');
    setShowEditChannelModal(true);
  };

  const canManageChannel = (channel: Channel): boolean => {
    return channel.created_by === user?.id && channel.created_by !== 'system';
  };

  const createChannel = async () => {
    if (!newChannelName.trim()) {
      Alert.alert('Fehler', 'Channel-Name ist erforderlich.');
      return;
    }

    try {
      const config = token ? {
        headers: { Authorization: `Bearer ${token}` }
      } : {};

      const channelData = {
        name: newChannelName.trim(),
        description: newChannelDescription.trim() || 'Benutzerdefinierter Channel',
        type: 'public'
      };

      console.log('📤 Erstelle neuen Channel:', channelData.name);

      // Channel über API erstellen
      const response = await axios.post(`${apiUrl}/api/channels`, channelData, config);
      
      if (response.data) {
        console.log('✅ Channel erfolgreich erstellt:', response.data.name);
        
        // Channel zur lokalen Liste hinzufügen
        setChannels(prev => [...prev, response.data]);
        
        // Zum neuen Channel wechseln
        setActiveChannel(response.data.id);
        
        // Modal schließen und Felder zurücksetzen
        setShowChannelModal(false);
        setNewChannelName('');
        setNewChannelDescription('');
        
        Alert.alert('✅ Erfolg', `Channel "${response.data.name}" wurde erstellt!`);
      }
    } catch (error: any) {
      console.error('❌ Fehler beim Erstellen des Channels:', error);
      const errorMsg = error.response?.data?.detail || 'Channel konnte nicht erstellt werden.';
      Alert.alert('Fehler', errorMsg);
    }
  };

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isOwnMessage = item.sender_id === user?.id;
    const showSender = index === 0 || messages[index - 1]?.sender_id !== item.sender_id;
    
    const messageTime = new Date(item.timestamp).toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit'
    });

    if (item.message_type === 'voice' && item.audio_data) {
      return (
        <View style={[
          styles.messageContainer,
          isOwnMessage ? styles.ownMessageContainer : styles.otherMessageContainer
        ]}>
          <View style={[
            styles.messageBubble,
            styles.voiceMessageBubble,
            isOwnMessage ? styles.ownVoiceBubble : styles.otherVoiceBubble
          ]}>
            <AudioPlayerSimple
              audioBase64={item.audio_data}
              duration={item.audio_duration}
              colors={colors}
              sender={item.sender_name}
              timestamp={item.timestamp}
            />
          </View>
        </View>
      );
    }

    return (
      <View style={[
        styles.messageContainer,
        isOwnMessage ? styles.ownMessageContainer : styles.otherMessageContainer
      ]}>
        {showSender && !isOwnMessage && (
          <Text style={[styles.senderName, { color: colors.primary }]}>
            {item.sender_name}
          </Text>
        )}
        <View style={[
          styles.messageBubble,
          isOwnMessage ? [styles.ownBubble, { backgroundColor: colors.primary }] 
                       : [styles.otherBubble, { backgroundColor: colors.card }]
        ]}>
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

  const renderChannelItem = ({ item }: { item: Channel }) => (
    <TouchableOpacity
      style={[
        styles.channelItem,
        {
          backgroundColor: activeChannel === item.id ? colors.primary : colors.card,
        }
      ]}
      onPress={() => setActiveChannel(item.id)}
    >
      <View style={styles.channelInfo}>
        <Ionicons 
          name={item.type === 'private' ? 'lock-closed' : 'chatbubbles'} 
          size={20} 
          color={activeChannel === item.id ? '#FFFFFF' : colors.text} 
        />
        <Text style={[
          styles.channelName,
          { color: activeChannel === item.id ? '#FFFFFF' : colors.text }
        ]}>
          {item.name}
        </Text>
      </View>
      {item.description && (
        <Text style={[
          styles.channelDescription,
          { color: activeChannel === item.id ? 'rgba(255,255,255,0.8)' : colors.textMuted }
        ]}>
          {item.description}
        </Text>
      )}
    </TouchableOpacity>
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="chatbubbles-outline" size={48} color={colors.textMuted} />
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
        Noch keine Nachrichten in #{activeChannel}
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
      {/* Header mit Channel-Info */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <View style={styles.headerLeft}>
          <Ionicons name="chatbubbles" size={24} color={colors.primary} />
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            #{activeChannel}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.headerButton, { backgroundColor: colors.primary }]}
          onPress={() => setShowChannelModal(true)}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Channel-Liste */}
      <ScrollView 
        horizontal 
        style={styles.channelList}
        contentContainerStyle={styles.channelListContent}
        showsHorizontalScrollIndicator={false}
      >
        {channels.map((channel) => (
          <View key={channel.id} style={styles.channelTabContainer}>
            <TouchableOpacity
              style={[
                styles.channelTab,
                {
                  backgroundColor: activeChannel === channel.id ? colors.primary : colors.card,
                  borderColor: colors.border
                }
              ]}
              onPress={() => setActiveChannel(channel.id)}
            >
              <Text style={[
                styles.channelTabText,
                { color: activeChannel === channel.id ? '#FFFFFF' : colors.text }
              ]}>
                #{channel.name}
              </Text>
            </TouchableOpacity>
            
            {/* Channel Management Buttons - only for creators */}
            {canManageChannel(channel) && (
              <View style={styles.channelManagement}>
                <TouchableOpacity
                  style={[styles.channelActionButton, { backgroundColor: colors.primary }]}
                  onPress={() => openEditChannel(channel)}
                >
                  <Ionicons name="pencil" size={12} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.channelActionButton, { backgroundColor: colors.error }]}
                  onPress={() => deleteChannel(channel)}
                >
                  <Ionicons name="trash" size={12} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      {/* Messages List */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        style={styles.messagesList}
        contentContainerStyle={messages.length === 0 ? styles.emptyList : styles.messagesContent}
        ListEmptyComponent={renderEmpty}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        refreshing={loading}
        onRefresh={() => loadMessages(activeChannel)}
        inverted={false} // Normale Reihenfolge: neue Nachrichten unten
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
            onChangeText={setNewMessage}
            placeholder={`Nachricht in #${activeChannel}...`}
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={1000}
          />

          {/* Voice Recorder */}
          <VoiceRecorderSimple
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
      </View>

      {/* Create Channel Modal */}
      <Modal
        visible={showChannelModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowChannelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Neuen Channel erstellen
              </Text>
              <TouchableOpacity
                onPress={() => setShowChannelModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Channel-Name *
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: colors.border
                  }
                ]}
                value={newChannelName}
                onChangeText={setNewChannelName}
                placeholder="z.B. einsatz-team-1"
                placeholderTextColor={colors.textMuted}
                maxLength={50}
              />

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Beschreibung
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  styles.textArea,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: colors.border
                  }
                ]}
                value={newChannelDescription}
                onChangeText={setNewChannelDescription}
                placeholder="Kurze Beschreibung des Channels..."
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={200}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton, { backgroundColor: colors.textMuted }]}
                  onPress={() => setShowChannelModal(false)}
                >
                  <Text style={styles.modalButtonText}>Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.createButton, { backgroundColor: colors.primary }]}
                  onPress={createChannel}
                >
                  <Text style={styles.modalButtonText}>Erstellen</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
      {/* Edit Channel Modal */}
      <Modal
        visible={showEditChannelModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditChannelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Channel bearbeiten
              </Text>
              <TouchableOpacity
                onPress={() => setShowEditChannelModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Channel-Name *
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: colors.border
                  }
                ]}
                value={newChannelName}
                onChangeText={setNewChannelName}
                placeholder="z.B. einsatz-team-1"
                placeholderTextColor={colors.textMuted}
                maxLength={50}
              />

              <Text style={[styles.inputLabel, { color: colors.text }]}>
                Beschreibung
              </Text>
              <TextInput
                style={[
                  styles.modalInput,
                  styles.textArea,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: colors.border
                  }
                ]}
                value={newChannelDescription}
                onChangeText={setNewChannelDescription}
                placeholder="Beschreibung des Channels..."
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={200}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton, { backgroundColor: colors.textMuted }]}
                  onPress={() => setShowEditChannelModal(false)}
                >
                  <Text style={styles.modalButtonText}>Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.createButton, { backgroundColor: colors.primary }]}
                  onPress={editChannel}
                >
                  <Text style={styles.modalButtonText}>Speichern</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelList: {
    maxHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  channelListContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  channelTabContainer: {
    marginRight: 8,
    position: 'relative',
  },
  channelTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  channelTabText: {
    fontSize: 14,
    fontWeight: '500',
  },
  channelManagement: {
    position: 'absolute',
    top: -6,
    right: -6,
    flexDirection: 'row',
  },
  channelActionButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 2,
  },
  messagesList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  messagesContent: {
    paddingTop: 8,
    paddingBottom: 8,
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
    marginVertical: 2,
    paddingHorizontal: 4,
  },
  ownMessageContainer: {
    alignItems: 'flex-end',
  },
  otherMessageContainer: {
    alignItems: 'flex-start',
  },
  senderName: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
    marginLeft: 12,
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
  ownBubble: {
    borderBottomRightRadius: 6,
  },
  otherBubble: {
    borderBottomLeftRadius: 6,
  },
  voiceMessageBubble: {
    padding: 0,
    backgroundColor: 'transparent',
    elevation: 0,
    shadowOpacity: 0,
  },
  ownVoiceBubble: {
    alignSelf: 'flex-end',
  },
  otherVoiceBubble: {
    alignSelf: 'flex-start',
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
    maxHeight: 120,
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
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '90%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    padding: 4,
  },
  modalBody: {
    gap: 16,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  cancelButton: {
    flex: 0.4,
  },
  createButton: {
    flex: 0.6,
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  
  // Channel List
  channelItem: {
    padding: 12,
    marginVertical: 4,
    borderRadius: 12,
  },
  channelInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  channelName: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  channelDescription: {
    fontSize: 12,
    marginLeft: 28,
  },
});

export default RealTimeChatSystem;