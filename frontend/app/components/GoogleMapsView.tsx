import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface GoogleMapsViewProps {
  incident: any;
}

const GoogleMapsView: React.FC<GoogleMapsViewProps> = ({ incident }) => {
  const colors = {
    text: '#1a1a1a',
    textMuted: '#6c757d',
    primary: '#2196F3',
    error: '#DC3545',
    warning: '#FFC107',
    success: '#28A745'
  };

  // GPS-Koordinaten aus verschiedenen Quellen extrahieren
  const getCoordinates = () => {
    console.log('🗺️ GoogleMapsView: Incident data:', incident);
    
    // Neue GPS-Struktur (nach Fix)
    if (incident?.location?.lat && incident?.location?.lng) {
      const coords = {
        lat: parseFloat(incident.location.lat),
        lng: parseFloat(incident.location.lng)
      };
      console.log('🎯 Gefunden: location.lat/lng:', coords);
      return coords;
    }
    
    // Alternative Struktur
    if (incident?.coordinates?.lat && incident?.coordinates?.lng) {
      const coords = {
        lat: parseFloat(incident.coordinates.lat),
        lng: parseFloat(incident.coordinates.lng)
      };
      console.log('🎯 Gefunden: coordinates.lat/lng:', coords);
      return coords;
    }
    
    console.log('❌ Keine GPS-Koordinaten gefunden');
    return null;
  };

  const coordinates = getCoordinates();

  const openInGoogleMaps = () => {
    if (coordinates) {
      const url = `https://www.google.com/maps/search/?api=1&query=${coordinates.lat},${coordinates.lng}`;
      console.log('🗺️ Öffne Google Maps:', url);
      
      if (Platform.OS === 'web') {
        window.open(url, '_blank');
      } else {
        Linking.openURL(url);
      }
    }
  };

  if (!coordinates) {
    return (
      <View style={styles.container}>
        <View style={styles.placeholderContainer}>
          <Ionicons name="location-outline" size={48} color={colors.textMuted} />
          <Text style={styles.placeholderTitle}>Keine GPS-Daten</Text>
          <Text style={styles.placeholderText}>
            📍 {incident?.address || 'Adresse nicht verfügbar'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.mapContainer}>
        <View style={styles.infoCard}>
          <Ionicons name="location" size={48} color={colors.primary} />
          <Text style={styles.title}>📍 {incident?.title || 'Vorfall'}</Text>
          <Text style={styles.address}>{incident?.address}</Text>
          <Text style={styles.coordinates}>
            GPS: {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
          </Text>
          
          <TouchableOpacity style={styles.button} onPress={openInGoogleMaps}>
            <Ionicons name="map" size={20} color="#FFFFFF" />
            <Text style={styles.buttonText}>🗺️ In Google Maps öffnen</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginTop: 8,
    height: 300,
    overflow: 'hidden',
  },
  mapContainer: {
    flex: 1,
    backgroundColor: '#f8f9fa',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  infoCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    minWidth: 280,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginTop: 12,
    textAlign: 'center',
  },
  address: {
    fontSize: 14,
    color: '#6c757d',
    marginTop: 8,
    textAlign: 'center',
  },
  coordinates: {
    fontSize: 12,
    color: '#6c757d',
    marginTop: 8,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    textAlign: 'center',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2196F3',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  placeholderContainer: {
    flex: 1,
    backgroundColor: '#f8f9fa',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  placeholderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#6c757d',
    marginTop: 12,
  },
  placeholderText: {
    fontSize: 14,
    color: '#6c757d',
    marginTop: 8,
    textAlign: 'center',
  },
});

export default GoogleMapsView;