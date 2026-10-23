const socketsByUser = new Map();

export const sessionVersionMatches = (tokenVersion, databaseVersion) =>
  Number(tokenVersion ?? 0) === Number(databaseVersion ?? 0);

export const registerUserSocket = (userId, socket, sessionId) => {
  const key = String(userId);
  let sockets = socketsByUser.get(key);
  if (!sockets) {
    sockets = new Set();
    socketsByUser.set(key, sockets);
  }
  sockets.add(socket);
  socket.data.sessionId = sessionId;

  const remove = () => {
    sockets.delete(socket);
    if (sockets.size === 0) socketsByUser.delete(key);
  };
  socket.once("disconnect", remove);
  return remove;
};

export const disconnectSessionSockets = (userId, sessionId) => {
  const sockets = socketsByUser.get(String(userId));
  if (!sockets) return 0;
  const matching = [...sockets].filter((socket) => String(socket.data.sessionId) === String(sessionId));
  for (const socket of matching) socket.disconnect(true);
  return matching.length;
};

export const disconnectUserSockets = (userId) => {
  const key = String(userId);
  const sockets = socketsByUser.get(key);
  if (!sockets) return 0;

  const activeSockets = [...sockets];
  socketsByUser.delete(key);
  for (const socket of activeSockets) socket.disconnect(true);
  return activeSockets.length;
};
