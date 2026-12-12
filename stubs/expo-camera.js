// Web stub: camera QR scanning is native-only; web demo uses paste instead.
const React = require('react')
const { View, Text } = require('react-native')
function CameraView(props) { return React.createElement(View, { style: props.style }, React.createElement(Text, null, 'Camera scanning is available in the Android app.')) }
function useCameraPermissions() { return [{ granted: false, canAskAgain: false }, async () => ({ granted: false })] }
module.exports = { CameraView, useCameraPermissions }
