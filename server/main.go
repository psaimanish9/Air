package main

import (
	"log"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

var (
	rooms = make(map[string]map[*websocket.Conn]bool)
	mu    sync.Mutex
)

func handleWebSocket(w http.ResponseWriter, r *http.Request) {

	roomID := r.URL.Query().Get("room")
	if roomID == "" {
		http.Error(w, "Missing 'room' query parameter", http.StatusBadRequest)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("Upgrade error:", err)
		return
	}

	mu.Lock()
	if rooms[roomID] == nil {
		rooms[roomID] = make(map[*websocket.Conn]bool)
	}
	rooms[roomID][conn] = true
	mu.Unlock()

	log.Printf("Client joined room: %s", roomID)

	defer func() {
		mu.Lock()
		delete(rooms[roomID], conn)

		if len(rooms[roomID]) == 0 {
			delete(rooms, roomID)
		}
		mu.Unlock()
		conn.Close()
		log.Printf("Client left room: %s", roomID)
	}()

	for {
		msgType, msg, err := conn.ReadMessage()
		if err != nil {
			break
		}

		log.Printf("Received msg %s", string(msg))

		mu.Lock()
		for client := range rooms[roomID] {
			if client == conn {
				continue
			}

			if err := client.WriteMessage(msgType, msg); err != nil {
				log.Println("Write error:", err)
				client.Close()
				delete(rooms[roomID], client)
			}
		}
		mu.Unlock()
	}
}

func main() {
	http.HandleFunc("/ws", handleWebSocket)

	http.Handle("/", http.FileServer(http.Dir("../web")))

	log.Println("Signaling server running on http://localhost:8080/ws")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
