# CallCue Assistant

Build this as an iPhone and Android app:

# Build a Cross-Platform Voice-First Call Reminder App

Act as a senior mobile app developer, UI/UX designer, and AI engineer. Build a production-quality mobile application for both **iOS and Android** called "CallMate" (working name).

## 1. Core Concept

Build an intelligent voice-powered call reminder application.

The primary purpose is to let users set reminders to call people through natural voice commands instead of manually filling out forms.

The experience should feel like talking to a personal assistant.

Examples of voice commands:

- "Remind me to call Rahul tomorrow at 10 AM."
- "I need to call Mom after reaching home."
- "Remind me to call the HR team on Monday at 3 PM."
- "Call Amit regarding the project tomorrow evening."
- "Remind me to call my manager in two hours."
- "I forgot to call Neha yesterday. Remind me today at 8 PM."
- "Every Friday, remind me to call Dad."
- "Remind me to follow up with the recruiter after three days."

The assistant must understand natural language, extract relevant information, and automatically create structured reminders.

## 2. Voice Assistant – The Main Feature

The home screen should prominently feature a beautiful animated microphone.

Users should be able to:

- Tap the microphone and speak.
- See live listening feedback.
- View speech transcription in real time.
- Receive spoken confirmation from the assistant.
- Correct or cancel a reminder through voice commands.
- Set multiple reminders in one conversation.

Example interaction:

User: "Remind me to call Rahul tomorrow at 10."

Assistant: "Sure! I'll remind you to call Rahul tomorrow at 10 AM."

User: "Actually, make it 11."

Assistant: "Done! I've updated your reminder to 11 AM."

Use native speech recognition and text-to-speech capabilities where available. AI/NLP should parse the command into structured reminder data.

## 3. Intelligent Reminder Management

Each reminder should support:

- Contact/person name.
- Phone number (optional).
- Reminder title.
- Date and time.
- Priority (Low, Medium, High).
- Notes or purpose of the call.
- Recurring reminders.
- Reminder status (Upcoming, Completed, Snoozed, Missed).
- Custom notification sound.
- Repeat notification until acknowledged.

Allow users to create, edit, delete, complete, and reschedule reminders.

## 4. Smart Notifications

Notifications are one of the most important parts of this application.

When a reminder is due, display:

"Time to call Rahul!"

Include quick actions:
- Call Now
- Remind Me in 10 Minutes
- Remind Me in 30 Minutes
- Mark as Done

If a phone number is available, Call Now should open the native phone dialer with that number.

Do not automatically place calls.

Support local notifications, notification permissions, background scheduling, and timezone-aware reminders.

## 5. Home Screen UI

Create a modern, premium-looking mobile interface.

The home screen should contain:

**Header**
- Greeting based on time of day.
- Current date.
- Small profile/settings icon.

**Voice Assistant**
- Large animated microphone button.
- Text: "What should I remind you?"
- Subtitle: "Just speak naturally."
- Listening and processing animation.

**Today's Reminders**
- List of upcoming call reminders.
- Contact name.
- Scheduled time.
- Purpose of call.
- Priority indicator.

**Quick Actions**
- Add Reminder.
- Upcoming Calls.
- Completed Calls.

**Bottom Navigation**
- Home.
- Reminders.
- History.
- Settings.

## 6. Reminder Screens

Build the following screens:

1. Home Dashboard.
2. Voice Assistant Screen.
3. Add/Edit Reminder Screen.
4. All Reminders Screen.
5. Reminder Details Screen.
6. Completed/Missed Call History.
7. Contacts Integration.
8. Settings and Preferences.

Users should also be able to create reminders manually without using voice.

## 7. AI Assistant Intelligence

The assistant must understand contextual commands.

Examples:

- "Move my Rahul reminder to tomorrow."
- "What calls do I have today?"
- "Which calls did I miss?"
- "Cancel my reminder to call Amit."
- "Remind me again after 15 minutes."
- "Create the same reminder every Monday."

If the date or time is ambiguous, ask a clarification question instead of guessing.

Use the user's local timezone when interpreting dates and times.

## 8. Contacts Integration

Allow users to optionally connect their phone contacts.

When someone says "Call Rahul", the assistant should try to identify Rahul from saved contacts.

If multiple people have the same name, ask the user to select the correct contact.

Never access contacts without explicit permission.

## 9. Design Language

The application should feel like a premium AI productivity product.

Design direction:
- Minimalist and modern.
- Clean typography.
- Rounded cards.
- Subtle gradients.
- Smooth micro-interactions.
- Beautiful microphone animation.
- Light and dark themes.
- Intuitive one-handed mobile navigation.

Avoid clutter, excessive colors, and generic dashboard templates.

The voice assistant should be the visual centerpiece.

## 10. Technical Requirements

Build a genuine cross-platform mobile application, not just a responsive website.

Preferred stack:
- React Native with Expo.
- TypeScript.
- Expo Router.
- Native speech recognition integration.
- Text-to-speech integration.
- Local notifications using Expo Notifications or an appropriate native implementation.
- SQLite or another reliable local database.
- Secure storage for user preferences.
- AI-powered natural-language date/time and intent parsing.

Design the architecture so that voice processing, reminder management, notifications, and UI are separate modules.

The application should work offline for manually created reminders and already scheduled notifications.

AI voice command processing may require internet connectivity.

## 11. Important Edge Cases

Handle:
- Missing date or time.
- Ambiguous contact names.
- Duplicate reminders.
- Past dates.
- Notification permission denied.
- Microphone permission denied.
- Timezone changes.
- Device restarts.
- Recurring reminders.
- Editing an existing reminder.
- Missed reminders.

Do not claim a reminder has been saved unless it has actually been persisted and successfully scheduled.

## 12. Final Deliverable

Build the complete application with functional navigation, working voice input, AI command interpretation, persistent reminder storage, and native notifications.

Prioritize the voice-first experience over unnecessary features.

The final result should feel like a personal AI assistant whose primary responsibility is making sure users never forget an important phone call.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/bd927366-74f2-435b-8d5e-87f15be3b973).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
