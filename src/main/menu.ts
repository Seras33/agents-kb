import { Menu, app, BrowserWindow } from 'electron';

export function buildAppMenu(getMainWindow: () => BrowserWindow | null): Menu {
  const isMac = process.platform === 'darwin';
  const send = (channel: string) => () => {
    getMainWindow()?.webContents.send(channel);
  };

  const template: Electron.MenuItemConstructorOptions[] = [
    // macOS app menu
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              {
                label: 'Settings...',
                accelerator: 'CmdOrCtrl+S',
                registerAccelerator: false,
                click: send('menu:open-settings'),
              },
              {
                label: 'Advanced Settings...',
                accelerator: 'CmdOrCtrl+,',
                registerAccelerator: false,
                click: send('menu:open-advanced-settings'),
              },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),

    // File
    {
      label: 'File',
      submenu: [
        {
          label: 'New Job',
          accelerator: 'CmdOrCtrl+N',
          registerAccelerator: false,
          click: send('menu:new-job'),
        },
        { type: 'separator' },
        ...(!isMac
          ? [
              {
                label: 'Settings...',
                accelerator: 'CmdOrCtrl+S',
                registerAccelerator: false,
                click: send('menu:open-settings'),
              },
              {
                label: 'Advanced Settings...',
                accelerator: 'CmdOrCtrl+,',
                registerAccelerator: false,
                click: send('menu:open-advanced-settings'),
              },
              { type: 'separator' as const },
            ]
          : []),
        isMac ? { role: 'close' as const } : { role: 'quit' as const },
      ],
    },

    // Edit
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },

    // View
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Sidebar',
          accelerator: 'CmdOrCtrl+Shift+B',
          registerAccelerator: false,
          click: send('menu:toggle-sidebar'),
        },
        {
          label: 'Toggle Terminal',
          accelerator: 'CmdOrCtrl+`',
          registerAccelerator: false,
          click: send('menu:toggle-terminal'),
        },
        {
          label: 'Git Panel',
          accelerator: 'CmdOrCtrl+K',
          registerAccelerator: false,
          click: send('menu:open-git-panel'),
        },
        {
          label: 'Search',
          accelerator: 'CmdOrCtrl+F',
          registerAccelerator: false,
          click: send('menu:search'),
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },

    // Window
    {
      role: 'windowMenu',
    },

    // Help
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for Updates...',
          click: send('menu:check-for-updates'),
        },
        { type: 'separator' },
        { role: 'toggleDevTools' },
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}
