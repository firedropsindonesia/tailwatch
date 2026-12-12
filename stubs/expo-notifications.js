// Web stub: local notifications are native-only.
module.exports = {
  setNotificationHandler: () => {},
  scheduleNotificationAsync: async () => 'web-stub',
  requestPermissionsAsync: async () => ({ granted: false }),
}
