import { Stack } from 'expo-router';
import React from 'react';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" backgroundColor="#1E40AF" />
      <Stack screenOptions={{ 
        headerShown: false,
        animation: 'slide_from_right'
      }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="home" />
        <Stack.Screen name="team" />
        <Stack.Screen name="incidents" />
        <Stack.Screen name="database" />
        <Stack.Screen name="reports" />
        <Stack.Screen name="settings" />
      </Stack>
    </>
  );
}