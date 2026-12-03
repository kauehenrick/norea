import notifee, { EventType } from '@notifee/react-native';
import { registerRootComponent } from 'expo';
import App from './App';
import { handleLockScreenAction } from './src/services/lockScreenTimer';

notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.ACTION_PRESS) await handleLockScreenAction(detail.pressAction?.id);
});

registerRootComponent(App);
