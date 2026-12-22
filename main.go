package main

import (
	"embed"
	"log"

	"keplertodo/services"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed assets/icon.png
var appIcon []byte

func main() {
	todoService, err := services.NewTodoService()
	if err != nil {
		log.Fatalf("failed to initialize todo service: %v", err)
	}
	localSyncService := services.NewLocalSyncService(todoService)

	app := application.New(application.Options{
		Name:        "kepler-todo",
		Description: "Kepler Todo - Simple, Colorful Multi-Project Tasks",
		Icon:        appIcon,
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Services: []application.Service{
			application.NewService(todoService),
			application.NewService(localSyncService),
		},
	})

	todoService.SetApp(app)

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Kepler Todo",
		Width:            1360,
		Height:           860,
		MinWidth:         480,
		MinHeight:        520,
		BackgroundColour: application.NewRGB(3, 7, 18),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
