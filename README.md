# FolioShelf — Offline Personal Library & Android Bookshelf

**FolioShelf** is an **offline-first** Android app (and installable PWA) that automatically organizes all the **PDFs** and **documents** (`EPUB`, `DOCX`, `DOC`, `Markdown`, `TXT`, `RTF`, `ODT`, `HTML`) on your phone onto classic wooden library shelves with every title clearly displayed.

> **100% Offline:** FolioShelf does not require internet access. Your name, uploaded photos, books, covers, reading progress, and bookmarks stay strictly on your device.

## Key Features

- **Personalized Time-of-Day Welcome**
  - Add your name (e.g. *Tunde*) and FolioShelf greets you every time you open the app based on the time of day (*"Welcome Tunde, good morning / good afternoon / good evening — what would you like to read today?"*), plus a quick **Continue Reading** shortcut.
- **Upload Any Photo of Your Choice (Offline)**
  - Upload a **Profile Photo**, a **Welcome Banner Photo**, and even **Custom Cover Images** for any book or document on your shelf. All images are compressed and saved locally on your device.
- **Automatic Android Phone Scanning (`FolioShelf.apk`)**
  - Grant Android file access permission once and FolioShelf automatically scans your `Downloads`, `Documents`, `Books`, WhatsApp/Telegram Documents, and other folders for all PDFs and documents.
  - Natively generates PDF cover thumbnails using Android's `PdfRenderer` and opens files directly from phone storage without duplicating them.
- **Wooden Library Bookshelf & 3 Views**
  - **Shelf View (Covers):** 3D hardcover volumes seated on beveled wooden planks with crisp title nameplates underneath.
  - **Standing Spines View:** Books standing side-by-side spine-out with vertical titles along every spine.
  - **Catalog List View:** Compact searchable catalog with progress bars and bookmark badges.
  - **4 Wood Finishes:** Walnut, Warm Oak, Mahogany, and Ebony.
- **Built-in Offline Readers with Progress, Bookmarks & Direct Share**
  - **PDF Reader:** Two-finger / thumb **pinch-to-zoom** (and double-tap zoom), switchable **Flip** (swipe or tap pages) and **Scroll** (continuous vertical scrolling) modes, page scrubber, Night Reading filter, and page bookmarks.
  - **EPUB Reader:** Table of Contents drawer, chapters, Paper / Sepia / Night themes, font controls, and bookmarks.
  - **DOCX, Markdown & TXT Reader:** Renders Word `.docx`, `.md`, and `.txt` directly inside the app with saved scroll progress and bookmarks.
  - **Direct Share:** Share any PDF or document directly from the reader or shelf to **WhatsApp, Gmail, Telegram**, and other apps on your phone.

## Install on Android

Download **[FolioShelf.apk](./FolioShelf.apk)** directly onto your Android phone, install it, and tap **Allow & Scan Phone** to load all your books onto your wooden shelf.

## Development & Building

```bash
npm install
npm run dev -- --host

# Build web assets & sync to Android
npm run build
npx cap copy android

# Compile Android APK (requires JDK 21+ & Android SDK)
cd android
./gradlew assembleDebug
```
