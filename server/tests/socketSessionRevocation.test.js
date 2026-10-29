import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { io as connectSocket } from "../../client/node_modules/socket.io-client/build/esm/index.js";
import {
  disconnectUserSockets,
  registerUserSocket,
} from "../sockets/sessionRegistry.js";
import { createSocketAuthMiddleware } from "../sockets/socketAuth.js";

test("Socket.IO rejects stale session versions and disconnects every live user socket", async (t) => {
  const httpServer = http.createServer();
  const socketServer = new Server(httpServer, { serveClient: false });
  const userId = `synthetic-${process.pid}`;
  const connectedClients = [];
  let userLookupCount = 0;

  const secret = "synthetic-socket-test-secret-with-32-bytes";
  socketServer.use(createSocketAuthMiddleware({
    jwtSecret: secret,
    getUserById: async (decoded) => {
      userLookupCount += 1;
      return {
        id: decoded.id,
        organization_id: "synthetic-org",
        is_active: true,
        organization_is_active: true,
        plan_is_active: true,
        session_version: 8,
      };
    },
  }));
  socketServer.on("connection", (socket) => registerUserSocket(userId, socket));

  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    for (const client of connectedClients) {
      client.disconnect();
    }
    socketServer.disconnectSockets(true);
    await new Promise((resolve) => socketServer.close(resolve));
  });

  const url = `http://127.0.0.1:${httpServer.address().port}`;
  const makeClient = (sessionVersion) => {
    const token = jwt.sign({ id: userId, sessionVersion }, secret, { expiresIn: "1m" });
    const client = connectSocket(url, {
      extraHeaders: { Cookie: `token=${token}` },
      transports: ["websocket"],
      reconnection: false,
      timeout: 2000,
    });
    connectedClients.push(client);
    return client;
  };

  const staleClient = makeClient(7);
  const staleFailure = await new Promise((resolve, reject) => {
    staleClient.once("connect_error", resolve);
    staleClient.once("connect", () => reject(new Error("Stale session connected")));
  });
  assert.equal(userLookupCount, 1, `handshake should reach auth middleware: ${staleFailure.message}`);
  staleClient.close();

  const clients = [makeClient(8), makeClient(8)];
  await Promise.all(clients.map((client) => new Promise((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
  })));

  assert.equal(disconnectUserSockets(userId), 2);
  await Promise.all(clients.map((client) => new Promise((resolve) => {
    if (!client.connected) return resolve();
    client.once("disconnect", resolve);
  })));
  assert.ok(clients.every((client) => !client.connected));
  assert.equal(disconnectUserSockets(userId), 0);
});

test("session-version revocation is wired to password, MFA, logout and deactivation flows", async () => {
  const authController = await (await import("node:fs/promises")).readFile(
    new URL("../contollers/authController.js", import.meta.url), "utf8",
  );
  const organizationController = await (await import("node:fs/promises")).readFile(
    new URL("../contollers/org_superAdmin.controller.js", import.meta.url), "utf8",
  );
  const superAdminController = await (await import("node:fs/promises")).readFile(
    new URL("../contollers/superAdminController.js", import.meta.url), "utf8",
  );

  const logoutStart = authController.indexOf("const logoutUser =");
  const logoutEnd = authController.indexOf("\nconst ", logoutStart + 1);
  assert.match(authController.slice(logoutStart, logoutEnd), /disconnectSessionSockets\(req\.user\.id, req\.user\.session_id\)/,
    "logout disconnects only the session being revoked");

  for (const handler of ["revokeSessions", "changePassword", "verifySetup", "disableMFA", "resetPassword"]) {
    const start = authController.indexOf(`const ${handler} =`);
    assert.notEqual(start, -1, `${handler} handler exists`);
    const nextHandler = authController.indexOf("\nconst ", start + 1);
    const body = authController.slice(start, nextHandler === -1 ? undefined : nextHandler);
    assert.match(body, /disconnectUserSockets\(/, `${handler} disconnects prior sockets`);
  }
  assert.match(organizationController, /const deleteEmployee =[\s\S]*?disconnectUserSockets\(employee\.id\)/);
  assert.match(organizationController, /deleteOrganizationAdmin[\s\S]*?disconnectUserSockets\(admin\.id\)/);
  assert.match(superAdminController, /if \(req\.body\.is_active === false\) disconnectUserSockets\(id\)/);
  assert.match(superAdminController, /deleteOrgAdmin[\s\S]*?disconnectUserSockets\(id\)/);
});
