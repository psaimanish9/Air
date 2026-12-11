let ws;
let pc;
const config = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

async function joinRoom() {
  const room = document.getElementById("roomInput").value;

  // 1. Get local camera and microphone
  const stream = await navigator.mediaDevices.getUserMedia({
    video: true,
    audio: true,
  });
  document.getElementById("localVideo").srcObject = stream;

  // 2. Create the WebRTC PeerConnection
  pc = new RTCPeerConnection(config);

  // Add our local camera/mic tracks to the connection
  stream.getTracks().forEach((track) => pc.addTrack(track, stream));

  // When the remote peer's video arrives, show it in remoteVideo
  pc.ontrack = (event) => {
    document.getElementById("remoteVideo").srcObject = event.streams[0];
  };

  // Whenever WebRTC finds a network path (ICE candidate), send it via Go
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      ws.send(
        JSON.stringify({ type: "candidate", candidate: event.candidate }),
      );
    }
  };

  // 3. Connect to your Go WebSocket server
  ws = new WebSocket(`ws://localhost:8080/ws?room=${room}`);

  // Handle incoming signaling messages from the other peer
  ws.onmessage = async (event) => {
    const data = JSON.parse(event.data);

    if (data.type === "offer") {
      await pc.setRemoteDescription(data.offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      ws.send(JSON.stringify({ type: "answer", answer }));
    } else if (data.type === "answer") {
      await pc.setRemoteDescription(data.answer);
    } else if (data.type === "candidate") {
      await pc.addIceCandidate(data.candidate);
    }
  };

  console.log("Joined room:", room);
}

async function startCall() {
  // Create an Offer and send it to the other peer via Go
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  ws.send(JSON.stringify({ type: "offer", offer }));
}
