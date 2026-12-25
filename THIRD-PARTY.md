# Parts made by others

AppleDHD is built with the work below. Each part belongs to its authors and keeps its own licence. The [AppleDHD licence](LICENSE) covers everything else and does not limit what these licences allow.

## Letters

| Font | Copyright | Licence |
|---|---|---|
| [Fredoka](https://github.com/hafontia/Fredoka-One) | 2016 The Fredoka Project Authors | SIL Open Font License 1.1 |
| [Nunito](https://github.com/googlefonts/nunito) | 2014 The Nunito Project Authors | SIL Open Font License 1.1 |
| Patrick Hand | 2012 Patrick Wagesreiter | SIL Open Font License 1.1 |

The Windows and Android apps carry versions of these fonts that were cut down and renamed. The full licence text travels with every copy: [web](public/fonts.txt), [Windows](apps/windows/AppleDHD/Assets/FONTS.txt), [Android](apps/android/app/src/main/assets/FONTS.txt).

## The website

| Part | Licence |
|---|---|
| [Next.js](https://github.com/vercel/next.js), [React](https://github.com/facebook/react) | MIT |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | MIT |
| [Capacitor](https://github.com/ionic-team/capacitor) and its plugins, [capacitor-community/media](https://github.com/capacitor-community/media) | MIT |
| [TypeScript](https://github.com/microsoft/TypeScript) (building only) | Apache 2.0 |
| [ESLint](https://github.com/eslint/eslint) (checking only) | MIT |

## The Windows app

| Part | Licence |
|---|---|
| [.NET](https://github.com/dotnet/runtime) | MIT |
| [Windows App SDK and WinUI 3](https://github.com/microsoft/WindowsAppSDK) | Microsoft's licence for the packages, MIT for the source |

## The Android app

| Part | Licence |
|---|---|
| [Kotlin](https://github.com/JetBrains/kotlin) and its coroutines | Apache 2.0 |
| [Jetpack Compose, Activity, Core and SplashScreen](https://github.com/androidx/androidx) | Apache 2.0 |
| [desugar_jdk_libs](https://github.com/google/desugar_jdk_libs) | GPL 2 with the Classpath Exception |
| [JUnit 4](https://github.com/junit-team/junit4) (testing only) | Eclipse Public License 1.0 |
| [Robolectric](https://github.com/robolectric/robolectric) (testing only) | MIT |

Every library these depend on is named, with its version, in [`package-lock.json`](package-lock.json) and in the project files under [`apps`](apps).

If something is missing here or wrong, please [open an issue](https://github.com/tonni19/AppleDHD/issues).
