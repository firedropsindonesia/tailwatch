// Web stub: Seeker Connect / MWA is Android-native. Web demo shows the
// wallet screen honestly; connect throws a clear message.
const unavailable = async () => { throw new Error('Seeker Connect runs in the Android app (install the APK or use Mock MWA Wallet on emulator).') }
module.exports = { SeekerConnect: { configure: async () => {}, restore: async () => null, connect: unavailable, disconnect: async () => {}, signMessages: unavailable, signIn: unavailable, signAndSendTransactions: unavailable } }
