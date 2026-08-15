const {
  contextBridge,
  ipcRenderer
} = require("electron");


contextBridge.exposeInMainWorld(
  "electronAPI",
  {

    /* =====================================================
       Window
    ===================================================== */

    closeWindow: () => {

      ipcRenderer.send(
        "close-window"
      );

    },


    toggleFullscreen: () => {

      ipcRenderer.send(
        "toggle-fullscreen"
      );

    },


    /* =====================================================
       Background Mode
    ===================================================== */

/* =====================================================
   Background Mode
===================================================== */

setBackgroundMode: (
  enabled
) => {

  return ipcRenderer.invoke(
    "set-background-mode",
    Boolean(enabled)
  );

},


getBackgroundMode: () => {

  return ipcRenderer.invoke(
    "get-background-mode"
  );

},


    /* =====================================================
       Show Window
    ===================================================== */

    showWindow: () => {

      return ipcRenderer.invoke(
        "show-window"
      );

    },


    /* =====================================================
       Hide Window
    ===================================================== */

    hideWindow: () => {

      return ipcRenderer.invoke(
        "hide-window"
      );

    },


    /* =====================================================
       Startup
    ===================================================== */

    setStartup: (
      enabled
    ) => {

      return ipcRenderer.invoke(
        "set-startup",
        Boolean(enabled)
      );

    },


    getStartup: () => {

      return ipcRenderer.invoke(
        "get-startup"
      );

    },


    /* =====================================================
       Download
    ===================================================== */

    downloadGame: () => {

      return ipcRenderer.invoke(
        "download-game"
      );

    },


    /* =====================================================
       Cancel Download
    ===================================================== */

    cancelDownload: () => {

      return ipcRenderer.invoke(
        "cancel-download"
      );

    },


    /* =====================================================
       Download State
    ===================================================== */

    isGameDownloading: () => {

      return ipcRenderer.invoke(
        "is-game-downloading"
      );

    },


    onDownloadState: (
      callback
    ) => {

      const listener = (
        event,
        state
      ) => {

        callback(state);

      };

      ipcRenderer.on(
        "download-state",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "download-state",
          listener
        );

      };

    },


    /* =====================================================
       Select Download Path
    ===================================================== */

    changeGamePath: () => {

      return ipcRenderer.invoke(
        "select-download-path"
      );

    },


    /* =====================================================
       Download Progress
    ===================================================== */

    onDownloadProgress: (
      callback
    ) => {

      const listener = (
        event,
        data
      ) => {

        callback(data);

      };

      ipcRenderer.on(
        "download-progress",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "download-progress",
          listener
        );

      };

    },


    /* =====================================================
       Download Complete
    ===================================================== */

    onDownloadComplete: (
      callback
    ) => {

      const listener = () => {

        callback();

      };

      ipcRenderer.on(
        "download-complete",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "download-complete",
          listener
        );

      };

    },


    /* =====================================================
       Download Cancelled
    ===================================================== */

    onDownloadCancelled: (
      callback
    ) => {

      const listener = () => {

        callback();

      };

      ipcRenderer.on(
        "download-cancelled",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "download-cancelled",
          listener
        );

      };

    },


    /* =====================================================
       Download Error
    ===================================================== */

    onDownloadError: (
      callback
    ) => {

      const listener = (
        event,
        error
      ) => {

        callback(error);

      };

      ipcRenderer.on(
        "download-error",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "download-error",
          listener
        );

      };

    },


    /* =====================================================
       Extraction Progress
    ===================================================== */

    onExtractProgress: (
      callback
    ) => {

      const listener = (
        event,
        data
      ) => {

        callback(data);

      };

      ipcRenderer.on(
        "extract-progress",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "extract-progress",
          listener
        );

      };

    },


    /* =====================================================
       Extraction Start
    ===================================================== */

    onExtractStart: (
      callback
    ) => {

      const listener = (
        event,
        data
      ) => {

        callback(data);

      };

      ipcRenderer.on(
        "extract-start",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "extract-start",
          listener
        );

      };

    },


    /* =====================================================
       Extraction Complete
    ===================================================== */

    onExtractComplete: (
      callback
    ) => {

      const listener = (
        event,
        data
      ) => {

        callback(data);

      };

      ipcRenderer.on(
        "extract-complete",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "extract-complete",
          listener
        );

      };

    },


    /* =====================================================
       Extraction Error
    ===================================================== */

    onExtractError: (
      callback
    ) => {

      const listener = (
        event,
        error
      ) => {

        callback(error);

      };

      ipcRenderer.on(
        "extract-error",
        listener
      );

      return () => {

        ipcRenderer.removeListener(
          "extract-error",
          listener
        );

      };

    },


    /* =====================================================
       Telegram
    ===================================================== */

    openTelegram: () => {

      return ipcRenderer.invoke(
        "open-telegram"
      );

    },


    /* =====================================================
       Website
    ===================================================== */

    openWebsite: () => {

      return ipcRenderer.invoke(
        "open-website"
      );

    }

  }
);