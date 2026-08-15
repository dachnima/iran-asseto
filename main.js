const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  shell,
  net,
  dialog,
  Tray,
  Menu
} = require("electron");

const { autoUpdater } = require("electron-updater");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");


/* =========================================================
   Electron Cache Fix
========================================================= */

// مسیر اختصاصی و قابل نوشتن برای Electron
const appDataPath =
  path.join(
    process.env.LOCALAPPDATA ||
    app.getPath("appData"),
    "IranAsseto"
  );

const cachePath =
  path.join(
    appDataPath,
    "Cache"
  );

try {

  // ساخت پوشه‌ها قبل از شروع BrowserWindow
  fs.mkdirSync(
    cachePath,
    {
      recursive: true
    }
  );

  // مسیر UserData
  app.setPath(
    "userData",
    appDataPath
  );

  // مسیر Cache
  app.setPath(
    "cache",
    cachePath
  );

  // مسیر Chromium disk cache
  app.commandLine.appendSwitch(
    "disk-cache-dir",
    cachePath
  );

  // GPU cache هم در همین مسیر
  app.commandLine.appendSwitch(
    "gpu-program-cache-dir",
    cachePath
  );

  console.log(
    "Electron UserData:",
    appDataPath
  );

  console.log(
    "Electron Cache:",
    cachePath
  );

}
catch (error) {

  console.error(
    "Electron cache setup error:",
    error
  );

}


/* =========================================================
   Global Variables
========================================================= */

let win = null;
let tray = null;

let isFullscreen = false;
let isAnimating = false;

let isQuitting = false;
let isHiddenToTray = false;

let activeDownloadRequest = null;
let activeDownloadFilePath = null;

let isDownloading = false;
let isCancellingDownload = false;
let isExtracting = false;

let selectedDownloadPath = null;


/* =========================================================
   Persistent Settings
========================================================= */

let runInBackground = false;

const settingsPath = path.join(
  app.getPath("userData"),
  "settings.json"
);


/* =========================================================
   Load Settings
========================================================= */

function loadSettings() {

  try {

    if (!fs.existsSync(settingsPath)) {

      runInBackground = false;

      return;

    }

    const data = fs.readFileSync(
      settingsPath,
      "utf8"
    );

    const settings = JSON.parse(data);

    runInBackground = Boolean(
      settings.runInBackground
    );

    console.log(
      "Background setting loaded:",
      runInBackground
    );

  }
  catch (error) {

    console.error(
      "Load settings error:",
      error
    );

    runInBackground = false;

  }

}


/* =========================================================
   Save Settings
========================================================= */

function saveSettings() {

  try {

    const userData = app.getPath(
      "userData"
    );

    if (!fs.existsSync(userData)) {

      fs.mkdirSync(
        userData,
        {
          recursive: true
        }
      );

    }

    const settings = {

      runInBackground:
        Boolean(runInBackground)

    };

    fs.writeFileSync(
      settingsPath,
      JSON.stringify(
        settings,
        null,
        2
      ),
      "utf8"
    );

    console.log(
      "Settings saved:",
      settings
    );

    return true;

  }
  catch (error) {

    console.error(
      "Save settings error:",
      error
    );

    return false;

  }

}


/* =========================================================
   Normal Window Bounds
========================================================= */

let currentNormalBounds = {

  x: 100,
  y: 100,
  width: 1200,
  height: 700

};


/* =========================================================
   Game Download URLs
========================================================= */

const GAME_DOWNLOAD_URLS = [

  "https://dl.gamenub.ir/Game/offline-game/Assetto-Corsa/Assetto.Corsa-ElAmigos-v1.16-Gamenub.ir.part1.rar",

  "https://dl.gamenub.ir/Game/offline-game/Assetto-Corsa/Assetto.Corsa-ElAmigos-v1.16-Gamenub.ir.part2.rar",

  "https://dl.gamenub.ir/Game/offline-game/Assetto-Corsa/Assetto.Corsa-ElAmigos-v1.16-Gamenub.ir.part3.rar",

  "https://dl.gamenub.ir/Game/offline-game/Assetto-Corsa/Assetto.Corsa-ElAmigos-v1.16-Gamenub.ir.part4.rar",

  "https://dl.gamenub.ir/Game/offline-game/Assetto-Corsa/Assetto.Corsa-ElAmigos-v1.16-Gamenub.ir.part5.rar"

];


/* =========================================================
   Create Window
========================================================= */

function createWindow() {

  if (win) {

    try {

      win.show();
      win.focus();

    }
    catch {}

    return;

  }


  win = new BrowserWindow({

    width: 1300,
    height: 600,

    frame: false,
    resizable: false,

  icon: path.join(
    __dirname,
    "files",
    "logo.png"
  ),


    webPreferences: {

      preload: path.join(
        __dirname,
        "preload.js"
      ),

      contextIsolation: true,
      nodeIntegration: false

    }

  });


  win.loadFile(
    path.join(
      __dirname,
      "setting.html"
    )
  );


  win.on(
    "resize",
    () => {

      if (
        !isFullscreen &&
        !isAnimating &&
        win
      ) {

        currentNormalBounds =
          win.getBounds();

      }

    }
  );


  win.on(
    "move",
    () => {

      if (
        !isFullscreen &&
        !isAnimating &&
        win
      ) {

        currentNormalBounds =
          win.getBounds();

      }

    }
  );


  win.on(
    "close",
    event => {

      if (isQuitting) {

        return;

      }


      /*
       * Background روشن:
       * پنجره فقط Hide می‌شود
       * و برنامه داخل Tray می‌ماند.
       */

      if (runInBackground) {

        event.preventDefault();

        hideWindowToTray();

        return;

      }


      /*
       * Background خاموش:
       * برنامه کاملاً بسته می‌شود.
       */

      isQuitting = true;

      isHiddenToTray = false;

      destroyTray();

    }
  );


  win.on(
    "closed",
    () => {

      win = null;

    }
  );

}


/* =========================================================
   Create Tray
========================================================= */

function createTray() {

  if (tray) {

    return;

  }


  const trayIcon = path.join(
    __dirname,
    "files",
    "logo.png"
  );


  if (!fs.existsSync(trayIcon)) {

    console.error(
      "Tray icon not found:",
      trayIcon
    );

    return;

  }


  try {

    tray = new Tray(
      trayIcon
    );


    tray.setToolTip(
      "IranAsseto"
    );


    const contextMenu =
      Menu.buildFromTemplate([

        {

          label:
            "باز کردن لانچر",

          click: () => {

            showWindow();

          }

        },

        {

          type:
            "separator"

        },

        {

          label:
            "خروج از لانچر",

          click: () => {

            isQuitting = true;

            isHiddenToTray = false;

            destroyTray();

            if (win) {

              win.destroy();

            }

            app.quit();

          }

        }

      ]);


    tray.setContextMenu(
      contextMenu
    );


    tray.on(
      "double-click",
      () => {

        showWindow();

      }
    );


    console.log(
      "Tray created."
    );

  }
  catch (error) {

    console.error(
      "Tray creation error:",
      error
    );

    tray = null;

  }

}


/* =========================================================
   Destroy Tray
========================================================= */

function destroyTray() {

  if (!tray) {

    return;

  }


  try {

    tray.destroy();

  }
  catch (error) {

    console.error(
      "Tray destroy error:",
      error
    );

  }


  tray = null;

}


/* =========================================================
   Show Window
========================================================= */

function showWindow() {

  if (!win) {

    createWindow();

    return;

  }


  isHiddenToTray = false;

  win.show();
  win.focus();

  destroyTray();

}


/* =========================================================
   Hide Window To Tray
========================================================= */

function hideWindowToTray() {

  if (!win) {

    return;

  }


  if (!runInBackground) {

    isQuitting = true;

    destroyTray();

    win.close();

    return;

  }


  isHiddenToTray = true;

  win.hide();

  createTray();

}


/* =========================================================
   Close Window
========================================================= */

ipcMain.on(
  "close-window",
  () => {

    if (!win) {

      return;

    }


    /*
     * Background خاموش
     */

    if (!runInBackground) {

      isQuitting = true;

      isHiddenToTray = false;

      destroyTray();

      win.close();

      return;

    }


    /*
     * Background روشن
     */

    hideWindowToTray();

  }
);


/* =========================================================
   Background Mode - GET
   فقط یک handler برای این channel
========================================================= */

ipcMain.handle(
  "get-background-mode",
  () => {

    return Boolean(
      runInBackground
    );

  }
);


/* =========================================================
   Background Mode - SET
========================================================= */

ipcMain.handle(
  "set-background-mode",
  (
    event,
    enabled
  ) => {

    try {

      runInBackground =
        Boolean(enabled);


      /*
       * مهم:
       * مقدار جدید را داخل settings.json ذخیره می‌کنیم.
       */

      const saved =
        saveSettings();


      console.log(
        "Background mode:",
        runInBackground
      );


      /*
       * اگر Background خاموش شد،
       * Tray هم دیگر نباید باقی بماند.
       */

      if (!runInBackground) {

        isHiddenToTray = false;

        destroyTray();

      }


      return {

        success:
          saved,

        enabled:
          runInBackground

      };

    }
    catch (error) {

      console.error(
        "Set background mode error:",
        error
      );

      return {

        success:
          false,

        enabled:
          runInBackground

      };

    }

  }
);


/* =========================================================
   Windows Startup
========================================================= */

ipcMain.handle(
  "get-startup",
  () => {

    try {

      const settings =
        app.getLoginItemSettings();

      return Boolean(
        settings.openAtLogin
      );

    }
    catch (error) {

      console.error(
        "Get startup error:",
        error
      );

      return false;

    }

  }
);


ipcMain.handle(
  "set-startup",
  (
    event,
    enabled
  ) => {

    try {

      app.setLoginItemSettings({

        openAtLogin:
          Boolean(enabled)

      });


      console.log(
        "Startup:",
        Boolean(enabled)
      );


      return true;

    }
    catch (error) {

      console.error(
        "Set startup error:",
        error
      );

      return false;

    }

  }
);


/* =========================================================
   Telegram
========================================================= */

ipcMain.handle(
  "open-telegram",
  async () => {

    try {

      await shell.openExternal(
        "https://t.me/joolitg"
      );

      return true;

    }
    catch (error) {

      console.error(
        "Telegram error:",
        error
      );

      return false;

    }

  }
);


/* =========================================================
   Website
========================================================= */

ipcMain.handle(
  "open-website",
  async () => {

    try {

      await shell.openExternal(
        "https://joolisite.com"
      );

      return true;

    }
    catch (error) {

      console.error(
        "Website error:",
        error
      );

      return false;

    }

  }
);


/* =========================================================
   Select Download Path
========================================================= */

ipcMain.handle(
  "select-download-path",
  async () => {

    if (!win) {

      return null;

    }


    if (
      isDownloading ||
      isExtracting
    ) {

      return null;

    }


    try {

      const result =
        await dialog.showOpenDialog(
          win,
          {

            title:
              "انتخاب مسیر دانلود",

            defaultPath:
              selectedDownloadPath ||
              app.getPath(
                "downloads"
              ),

            properties: [
              "openDirectory",
              "createDirectory"
            ]

          }
        );


      if (
        result.canceled ||
        !result.filePaths ||
        !result.filePaths[0]
      ) {

        return null;

      }


      selectedDownloadPath =
        result.filePaths[0];


      console.log(
        "Selected Download Path:",
        selectedDownloadPath
      );


      return selectedDownloadPath;

    }
    catch (error) {

      console.error(
        "Select path error:",
        error
      );

      return null;

    }

  }
);


/* =========================================================
   Check Download State
========================================================= */

ipcMain.handle(
  "is-game-downloading",
  () => {

    return (
      isDownloading ||
      isExtracting
    );

  }
);


/* =========================================================
   Send Download State
========================================================= */

function sendDownloadState(state) {

  if (!win) {

    return;

  }


  try {

    win.webContents.send(
      "download-state",
      state
    );

  }
  catch (error) {

    console.error(
      "Download state send error:",
      error
    );

  }

}


/* =========================================================
   Send Download Cancelled
========================================================= */

function sendDownloadCancelled() {

  if (!win) {

    return;

  }


  try {

    win.webContents.send(
      "download-cancelled"
    );

  }
  catch (error) {

    console.error(
      "Download cancelled send error:",
      error
    );

  }

}


/* =========================================================
   Get Remote File Size
========================================================= */

function getRemoteFileSize(url) {

  return new Promise(
    resolve => {

      try {

        const request =
          net.request({

            method:
              "HEAD",

            url:
              url

          });


        request.setHeader(
          "User-Agent",
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/151.0.0.0 Safari/537.36"
        );


        request.setHeader(
          "Accept",
          "*/*"
        );


        request.on(
          "redirect",
          () => {

            try {

              request.followRedirect();

            }
            catch {}

          }
        );


        request.on(
          "response",
          response => {

            let contentLength =
              response.headers[
                "content-length"
              ];


            if (
              Array.isArray(
                contentLength
              )
            ) {

              contentLength =
                contentLength[0];

            }


            const size =
              Number(
                contentLength
              ) || 0;


            resolve(size);

          }
        );


        request.on(
          "error",
          error => {

            console.error(
              "HEAD request error:",
              error
            );

            resolve(0);

          }
        );


        request.end();

      }
      catch (error) {

        console.error(
          "HEAD setup error:",
          error
        );

        resolve(0);

      }

    }
  );

}


/* =========================================================
   Send Download Progress
========================================================= */

function sendDownloadProgress(
  percent,
  downloaded,
  total,
  part,
  totalParts
) {

  if (!win) {

    return;

  }


  try {

    win.webContents.send(
      "download-progress",
      {

        percent:
          Math.min(
            100,
            Math.max(
              0,
              percent
            )
          ),

        progress:
          Math.min(
            100,
            Math.max(
              0,
              percent
            )
          ),

        downloaded:
          downloaded,

        total:
          total,

        part:
          part,

        totalParts:
          totalParts

      }
    );

  }
  catch (error) {

    console.error(
      "Progress error:",
      error
    );

  }

}


/* =========================================================
   Existing File Size
========================================================= */

function getExistingFileSize(filePath) {

  try {

    if (
      fs.existsSync(filePath)
    ) {

      const stat =
        fs.statSync(filePath);


      if (
        stat.isFile()
      ) {

        return stat.size;

      }

    }

  }
  catch (error) {

    console.error(
      "Existing file size error:",
      error
    );

  }


  return 0;

}


/* =========================================================
   Find 7-Zip
========================================================= */

function find7Zip() {

  const local7z =
    path.join(
      __dirname,
      "7zip",
      "7z.exe"
    );


  if (
    fs.existsSync(local7z)
  ) {

    return local7z;

  }


  const programFiles =
    process.env.ProgramFiles ||
    "C:\\Program Files";


  const programFilesX86 =
    process.env["ProgramFiles(x86)"] ||
    "C:\\Program Files (x86)";


  const possiblePaths = [

    path.join(
      programFiles,
      "7-Zip",
      "7z.exe"
    ),

    path.join(
      programFilesX86,
      "7-Zip",
      "7z.exe"
    )

  ];


  for (
    const filePath of possiblePaths
  ) {

    if (
      fs.existsSync(filePath)
    ) {

      return filePath;

    }

  }


  return null;

}


/* =========================================================
   Extract With 7-Zip
========================================================= */

function extractWith7Zip(
  archivePath,
  outputPath
) {

  return new Promise(
    (
      resolve,
      reject
    ) => {

      const sevenZip =
        find7Zip();


      if (!sevenZip) {

        reject(
          new Error(
            "7-Zip پیدا نشد. فایل 7z.exe را داخل پوشه 7zip پروژه قرار بده."
          )
        );

        return;

      }


      if (
        !fs.existsSync(
          archivePath
        )
      ) {

        reject(
          new Error(
            "Part1.rar پیدا نشد."
          )
        );

        return;

      }


      if (
        !fs.existsSync(
          outputPath
        )
      ) {

        fs.mkdirSync(
          outputPath,
          {
            recursive: true
          }
        );

      }


      const args = [

        "x",

        archivePath,

        `-o${outputPath}`,

        "-y",

        "-aoa",

        "-bsp1"

      ];


      const extractor =
        spawn(
          sevenZip,
          args,
          {
            windowsHide:
              true
          }
        );


      let errorOutput = "";


      extractor.stdout.on(
        "data",
        data => {

          const text =
            data.toString();


          console.log(
            "[7-Zip]",
            text
          );


          const matches =
            text.match(
              /(\d{1,3})%/g
            );


          if (
            matches &&
            matches.length
          ) {

            const last =
              matches[
                matches.length - 1
              ];


            const percent =
              parseInt(
                last.replace(
                  "%",
                  ""
                ),
                10
              );


            if (
              !isNaN(percent) &&
              win
            ) {

              win.webContents.send(
                "extract-progress",
                {

                  percent:
                    Math.min(
                      100,
                      Math.max(
                        0,
                        percent
                      )
                    )

                }
              );

            }

          }

        }
      );


      extractor.stderr.on(
        "data",
        data => {

          const text =
            data.toString();

          errorOutput += text;

          console.error(
            "[7-Zip ERROR]",
            text
          );

        }
      );


      extractor.on(
        "error",
        error => {

          reject(error);

        }
      );


      extractor.on(
        "close",
        code => {

          console.log(
            "7-Zip exit code:",
            code
          );


          if (
            code === 0 ||
            code === 1
          ) {

            resolve({

              success:
                true,

              code:
                code

            });

            return;

          }


          reject(
            new Error(
              "7-Zip extraction failed. Code: " +
              code +
              "\n" +
              errorOutput
            )
          );

        }
      );

    }
  );

}


/* =========================================================
   Download One Part - RESUMABLE
========================================================= */

function downloadPart(
  url,
  filePath,
  partNumber,
  totalParts,
  completedBefore,
  totalDownloadSize,
  expectedPartSize
) {

  return new Promise(
    (
      resolve,
      reject
    ) => {

      let request = null;
      let file = null;

      let settled = false;
      let downloadedSize = 0;


      let existingSize =
        getExistingFileSize(
          filePath
        );


      if (
        expectedPartSize > 0 &&
        existingSize >= expectedPartSize
      ) {

        resolve({

          success:
            true,

          size:
            expectedPartSize,

          resumed:
            true,

          alreadyComplete:
            true

        });

        return;

      }


      const finishCancelled = () => {

        if (settled) {

          return;

        }


        settled = true;


        try {

          if (file) {

            file.destroy();

          }

        }
        catch {}


        activeDownloadRequest =
          null;

        activeDownloadFilePath =
          null;


        resolve({

          success:
            false,

          cancelled:
            true,

          size:
            existingSize +
            downloadedSize

        });

      };


      try {

        request =
          net.request({

            method:
              "GET",

            url:
              url

          });


        activeDownloadRequest =
          request;


        activeDownloadFilePath =
          filePath;


        request.setHeader(
          "User-Agent",
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/151.0.0.0 Safari/537.36"
        );


        request.setHeader(
          "Accept",
          "*/*"
        );


        if (
          existingSize > 0
        ) {

          request.setHeader(
            "Range",
            `bytes=${existingSize}-`
          );

        }


        request.on(
          "redirect",
          () => {

            try {

              request.followRedirect();

            }
            catch (error) {

              if (!settled) {

                settled = true;

                reject(error);

              }

            }

          }
        );


        request.on(
          "response",
          response => {

            if (settled) {

              return;

            }


            console.log(
              "Part",
              partNumber,
              "HTTP:",
              response.statusCode
            );


            let appendMode =
              existingSize > 0 &&
              response.statusCode === 206;


            if (
              response.statusCode < 200 ||
              response.statusCode >= 300
            ) {

              settled = true;

              activeDownloadRequest =
                null;

              activeDownloadFilePath =
                null;


              reject(
                new Error(
                  "HTTP Error: " +
                  response.statusCode +
                  " - Part " +
                  partNumber
                )
              );

              return;

            }


            if (!appendMode) {

              existingSize = 0;

            }


            try {

              file =
                fs.createWriteStream(
                  filePath,
                  {

                    flags:
                      appendMode
                        ? "a"
                        : "w"

                  }
                );

            }
            catch (error) {

              settled = true;

              activeDownloadRequest =
                null;

              activeDownloadFilePath =
                null;

              reject(error);

              return;

            }


            sendDownloadProgress(

              totalDownloadSize > 0

                ?

                  (
                    (
                      completedBefore +
                      existingSize
                    ) /
                    totalDownloadSize
                  ) *
                  100

                :

                  0,

              completedBefore +
                existingSize,

              totalDownloadSize,

              partNumber,

              totalParts

            );


            response.on(
              "data",
              chunk => {

                if (settled) {

                  return;

                }


                if (
                  isCancellingDownload
                ) {

                  try {

                    response.destroy();

                  }
                  catch {}


                  finishCancelled();

                  return;

                }


                downloadedSize +=
                  chunk.length;


                const currentDownloaded =
                  completedBefore +
                  existingSize +
                  downloadedSize;


                let percent = 0;


                if (
                  totalDownloadSize > 0
                ) {

                  percent =
                    (
                      currentDownloaded /
                      totalDownloadSize
                    ) *
                    100;

                }
                else if (
                  expectedPartSize > 0
                ) {

                  const currentPart =
                    existingSize +
                    downloadedSize;


                  percent =
                    (

                      (
                        partNumber - 1
                      ) +

                      (
                        currentPart /
                        expectedPartSize
                      )

                    ) /
                    totalParts *
                    100;

                }


                sendDownloadProgress(

                  percent,

                  currentDownloaded,

                  totalDownloadSize,

                  partNumber,

                  totalParts

                );


                try {

                  file.write(
                    chunk
                  );

                }
                catch (error) {

                  try {

                    response.destroy();

                  }
                  catch {}


                  try {

                    file.destroy();

                  }
                  catch {}


                  if (!settled) {

                    settled = true;

                    activeDownloadRequest =
                      null;

                    activeDownloadFilePath =
                      null;

                    reject(error);

                  }

                }

              }
            );


            response.on(
              "end",
              () => {

                if (settled) {

                  return;

                }


                if (
                  isCancellingDownload
                ) {

                  finishCancelled();

                  return;

                }


                file.end(
                  () => {

                    if (settled) {

                      return;

                    }


                    settled = true;

                    activeDownloadRequest =
                      null;

                    activeDownloadFilePath =
                      null;


                    const finalSize =
                      existingSize +
                      downloadedSize;


                    resolve({

                      success:
                        true,

                      size:
                        finalSize,

                      resumed:
                        existingSize > 0

                    });

                  }
                );

              }
            );


            response.on(
              "error",
              error => {

                if (settled) {

                  return;

                }


                if (
                  isCancellingDownload
                ) {

                  finishCancelled();

                  return;

                }


                try {

                  if (file) {

                    file.destroy();

                  }

                }
                catch {}


                settled = true;

                activeDownloadRequest =
                  null;

                activeDownloadFilePath =
                  null;


                reject(error);

              }
            );


            if (file) {

              file.on(
                "error",
                error => {

                  if (settled) {

                    return;

                  }


                  if (
                    isCancellingDownload
                  ) {

                    finishCancelled();

                    return;

                  }


                  try {

                    file.destroy();

                  }
                  catch {}


                  settled = true;

                  activeDownloadRequest =
                    null;

                  activeDownloadFilePath =
                    null;


                  reject(error);

                }
              );

            }

          }
        );


        request.on(
          "error",
          error => {

            if (settled) {

              return;

            }


            if (
              isCancellingDownload
            ) {

              finishCancelled();

              return;

            }


            settled = true;

            activeDownloadRequest =
              null;

            activeDownloadFilePath =
              null;


            reject(error);

          }
        );


        request.end();

      }
      catch (error) {

        if (settled) {

          return;

        }


        settled = true;

        activeDownloadRequest =
          null;

        activeDownloadFilePath =
          null;


        reject(error);

      }

    }
  );

}


/* =========================================================
   Cancel Download
========================================================= */

ipcMain.handle(
  "cancel-download",
  async () => {

    if (!isDownloading) {

      return {

        success:
          false,

        alreadyStopped:
          true

      };

    }


    if (
      isCancellingDownload
    ) {

      return {

        success:
          false,

        alreadyCancelling:
          true

      };

    }


    isCancellingDownload =
      true;


    if (
      activeDownloadRequest
    ) {

      try {

        activeDownloadRequest.abort();

      }
      catch (error) {

        console.error(
          "Abort request error:",
          error
        );

      }

    }


    isDownloading = false;


    activeDownloadRequest =
      null;


    sendDownloadState(
      false
    );


    sendDownloadCancelled();


    return {

      success:
        true

    };

  }
);


/* =========================================================
   Download Game
========================================================= */

ipcMain.handle(
  "download-game",
  async () => {

    if (
      isDownloading ||
      isExtracting
    ) {

      return {

        success:
          false,

        alreadyDownloading:
          true

      };

    }


    isDownloading = true;

    isCancellingDownload =
      false;


    sendDownloadState(
      true
    );


    try {

      const baseDownloadPath =
        selectedDownloadPath ||
        app.getPath(
          "downloads"
        );


      const downloadFolder =
        path.join(
          baseDownloadPath,
          "Assetto Corsa"
        );


      if (
        !fs.existsSync(
          downloadFolder
        )
      ) {

        fs.mkdirSync(
          downloadFolder,
          {
            recursive: true
          }
        );

      }


      const files =
        GAME_DOWNLOAD_URLS.map(
          (
            url,
            index
          ) => {

            const partNumber =
              index + 1;


            return {

              url:
                url,

              fileName:
                `AssetoCorsa - Part${partNumber}.rar`

            };

          }
        );


      if (win) {

        win.webContents.send(
          "download-progress",
          {

            percent:
              0,

            progress:
              0,

            downloaded:
              0,

            total:
              0,

            part:
              0,

            totalParts:
              files.length,

            preparing:
              true

          }
        );

      }


      const partSizes = [];


      for (
        let i = 0;
        i < files.length;
        i++
      ) {

        if (
          isCancellingDownload
        ) {

          break;

        }


        const size =
          await getRemoteFileSize(
            files[i].url
          );


        partSizes.push(
          size
        );


        console.log(
          "Part",
          i + 1,
          "size:",
          size
        );

      }


      if (
        isCancellingDownload
      ) {

        isDownloading = false;

        isCancellingDownload =
          false;

        activeDownloadRequest =
          null;

        activeDownloadFilePath =
          null;


        sendDownloadState(
          false
        );


        return {

          success:
            false,

          cancelled:
            true

        };

      }


      const totalDownloadSize =
        partSizes.reduce(
          (
            total,
            size
          ) => {

            return total + size;

          },
          0
        );


      let existingTotal = 0;


      for (
        let i = 0;
        i < files.length;
        i++
      ) {

        const filePath =
          path.join(
            downloadFolder,
            files[i].fileName
          );


        const existing =
          getExistingFileSize(
            filePath
          );


        const expected =
          partSizes[i] ||
          0;


        existingTotal +=

          expected > 0

            ?

              Math.min(
                existing,
                expected
              )

            :

              existing;

      }


      if (
        totalDownloadSize > 0
      ) {

        sendDownloadProgress(

          (
            existingTotal /
            totalDownloadSize
          ) *
          100,

          existingTotal,

          totalDownloadSize,

          0,

          files.length

        );

      }


      let completedBefore = 0;


      for (
        let i = 0;
        i < files.length;
        i++
      ) {

        if (
          isCancellingDownload
        ) {

          break;

        }


        const partNumber =
          i + 1;


        const file =
          files[i];


        const filePath =
          path.join(
            downloadFolder,
            file.fileName
          );


        const expectedPartSize =
          partSizes[i] ||
          0;


        const existingSize =
          getExistingFileSize(
            filePath
          );


        if (
          expectedPartSize > 0 &&
          existingSize >= expectedPartSize
        ) {

          completedBefore +=
            expectedPartSize;


          sendDownloadProgress(

            (
              completedBefore /
              totalDownloadSize
            ) *
            100,

            completedBefore,

            totalDownloadSize,

            partNumber,

            files.length

          );


          continue;

        }


        const result =
          await downloadPart(

            file.url,

            filePath,

            partNumber,

            files.length,

            completedBefore,

            totalDownloadSize,

            expectedPartSize

          );


        if (
          result.cancelled
        ) {

          isDownloading = false;

          isCancellingDownload =
            false;

          activeDownloadRequest =
            null;

          activeDownloadFilePath =
            null;


          sendDownloadState(
            false
          );


          sendDownloadCancelled();


          return {

            success:
              false,

            cancelled:
              true,

            path:
              downloadFolder

          };

        }


        completedBefore +=
          result.size;


        if (win) {

          const percent =
            totalDownloadSize > 0

              ?

                (
                  completedBefore /
                  totalDownloadSize
                ) *
                100

              :

                (
                  partNumber /
                  files.length
                ) *
                100;


          win.webContents.send(
            "download-progress",
            {

              percent:
                percent,

              progress:
                percent,

              downloaded:
                completedBefore,

              total:
                totalDownloadSize,

              part:
                partNumber,

              totalParts:
                files.length,

              partComplete:
                true

            }
          );

        }

      }


      if (
        isCancellingDownload
      ) {

        isDownloading = false;

        isCancellingDownload =
          false;

        activeDownloadRequest =
          null;

        activeDownloadFilePath =
          null;


        sendDownloadState(
          false
        );


        sendDownloadCancelled();


        return {

          success:
            false,

          cancelled:
            true,

          path:
            downloadFolder

        };

      }


      console.log(
        "ALL PARTS DOWNLOADED"
      );


      isDownloading = false;


      activeDownloadRequest =
        null;

      activeDownloadFilePath =
        null;


      isExtracting = true;


      sendDownloadState(
        true
      );


      const firstPartPath =
        path.join(
          downloadFolder,
          files[0].fileName
        );


      const extractedGamePath =
        path.join(
          downloadFolder,
          "Game"
        );


      if (win) {

        win.webContents.send(
          "extract-start",
          {

            status:
              "در حال استخراج بازی..."

          }
        );


        win.webContents.send(
          "extract-progress",
          {

            percent:
              0

          }
        );

      }


      try {

        await extractWith7Zip(
          firstPartPath,
          extractedGamePath
        );


        console.log(
          "EXTRACTION COMPLETE"
        );


        if (win) {

          win.webContents.send(
            "extract-progress",
            {

              percent:
                100

            }
          );


          win.webContents.send(
            "extract-complete",
            {

              path:
                extractedGamePath

            }
          );

        }

      }
      catch (extractError) {

        console.error(
          "Extraction error:",
          extractError
        );


        isExtracting = false;


        sendDownloadState(
          false
        );


        if (win) {

          win.webContents.send(
            "extract-error",
            extractError.message ||
            String(
              extractError
            )
          );

        }


        return {

          success:
            false,

          extractionError:
            true,

          error:
            extractError.message ||
            String(
              extractError
            ),

          path:
            downloadFolder

        };

      }


      isExtracting = false;


      if (win) {

        win.webContents.send(
          "download-progress",
          {

            percent:
              100,

            progress:
              100,

            downloaded:
              totalDownloadSize,

            total:
              totalDownloadSize,

            part:
              files.length,

            totalParts:
              files.length,

            complete:
              true

          }
        );


        win.webContents.send(
          "download-complete"
        );

      }


      sendDownloadState(
        false
      );


      return {

        success:
          true,

        path:
          downloadFolder,

        extractedPath:
          extractedGamePath,

        files:
          files.map(
            file =>
              file.fileName
          )

      };

    }
    catch (error) {

      console.error(
        "Download error:",
        error
      );


      if (
        isCancellingDownload
      ) {

        isDownloading = false;

        isCancellingDownload =
          false;

        activeDownloadRequest =
          null;

        activeDownloadFilePath =
          null;


        sendDownloadState(
          false
        );


        sendDownloadCancelled();


        return {

          success:
            false,

          cancelled:
            true

        };

      }


      isDownloading = false;

      isExtracting = false;

      isCancellingDownload =
        false;

      activeDownloadRequest =
        null;

      activeDownloadFilePath =
        null;


      sendDownloadState(
        false
      );


      if (win) {

        win.webContents.send(
          "download-error",
          error.message ||
          String(
            error
          )
        );

      }


      throw error;

    }

  }
);


/* =========================================================
   Fullscreen
========================================================= */

ipcMain.on(
  "toggle-fullscreen",
  () => {

    if (
      !win ||
      isAnimating
    ) {

      return;

    }


    isAnimating = true;


    const display =
      screen.getDisplayMatching(
        win.getBounds()
      );


    const workArea =
      display.workArea;


    const current =
      win.getBounds();


    let start;
    let target;


    if (
      !isFullscreen
    ) {

      currentNormalBounds = {

        x:
          current.x,

        y:
          current.y,

        width:
          current.width,

        height:
          current.height

      };


      target = {

        x:
          workArea.x,

        y:
          workArea.y,

        width:
          workArea.width,

        height:
          workArea.height

      };


      start = {

        x:
          current.x,

        y:
          current.y,

        width:
          current.width,

        height:
          current.height

      };

    }
    else {

      target =
        currentNormalBounds;


      start = {

        x:
          current.x,

        y:
          current.y,

        width:
          current.width,

        height:
          current.height

      };

    }


    const duration =
      300;


    const startTime =
      Date.now();


    function animate() {

      if (!win) {

        isAnimating = false;

        return;

      }


      const elapsed =
        Date.now() -
        startTime;


      let progress =
        elapsed /
        duration;


      if (
        progress > 1
      ) {

        progress = 1;

      }


      const eased =
        1 -
        Math.pow(
          1 - progress,
          3
        );


      const bounds = {

        x:
          Math.round(
            start.x +
            (
              target.x -
              start.x
            ) *
            eased
          ),

        y:
          Math.round(
            start.y +
            (
              target.y -
              start.y
            ) *
            eased
          ),

        width:
          Math.round(
            start.width +
            (
              target.width -
              start.width
            ) *
            eased
          ),

        height:
          Math.round(
            start.height +
            (
              target.height -
              start.height
            ) *
            eased
          )

      };


      win.setBounds(
        bounds
      );


      if (
        progress < 1
      ) {

        setImmediate(
          animate
        );

      }
      else {

        isFullscreen =
          !isFullscreen;

        isAnimating = false;

      }

    }


    animate();

  }
);

/* =========================================================
   Auto Update
========================================================= */

function checkForUpdates() {

  if (!app.isPackaged) {

    console.log(
      "Auto Update skipped: app is not packaged."
    );

    return;

  }

  console.log(
    "Checking for updates..."
  );

  autoUpdater.checkForUpdatesAndNotify();

}

/* =========================================================
   App Ready
========================================================= */

app.whenReady().then(
  () => {

    /*
     * تنظیمات قبلی را قبل از ساخت Window بخوان
     */

    loadSettings();


    if (
      process.platform ===
      "win32"
    ) {

      app.setAppUserModelId(
        "IranAsseto"
      );

    }


    createWindow();


    app.on(
      "activate",
      () => {

        if (
          BrowserWindow
            .getAllWindows()
            .length === 0
        ) {

          createWindow();

        }
        else {

          showWindow();

        }

      }
    );

  }
);




/* =========================================================
   Before Quit
========================================================= */

app.on(
  "before-quit",
  () => {

    isQuitting = true;

    isHiddenToTray = false;

    destroyTray();

  }
);


/* =========================================================
   Window All Closed
========================================================= */

app.on(
  "window-all-closed",
  () => {

    if (
      isHiddenToTray &&
      !isQuitting
    ) {

      return;

    }


    if (
      process.platform !==
      "darwin"
    ) {

      app.quit();

    }

  }
);