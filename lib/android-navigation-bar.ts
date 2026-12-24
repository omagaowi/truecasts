import * as NavigationBar from 'expo-navigation-bar';
import { Platform } from 'react-native';

export async function setAndroidNavigationBar(theme: 'light' | 'dark') {
  if (Platform.OS !== 'android') return;
  try {
    await NavigationBar.setButtonStyleAsync(theme === 'dark' ? 'light' : 'dark');
    await NavigationBar.setBackgroundColorAsync(theme === 'dark' ? '#000000' : '#ffffff');
  } catch (e) {
    // Edge-to-edge mode may not support setBackgroundColorAsync
  }
}
