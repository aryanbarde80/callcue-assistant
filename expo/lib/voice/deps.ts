import { findContacts } from "../contacts";
import { confirmAlert } from "../notify";
import { getPrefs } from "../prefs";
import {
  addReminder,
  completeReminder,
  getReminders,
  removeReminder,
  rescheduleReminder,
  snoozeReminder,
  updateReminder,
} from "../reminders/store";
import type { Deps } from "./assistant";

/** The assistant's hands: the saved reminders, the phone's contacts and its alerts. */
export const assistantDeps: Deps = {
  now: () => new Date(),
  list: getReminders,
  add: (input) => addReminder({ ...input, repeatUntilAck: getPrefs().repeatByDefault, sound: getPrefs().alertSound }),
  reschedule: rescheduleReminder,
  update: updateReminder,
  remove: removeReminder,
  complete: (id) => completeReminder(id),
  snooze: (id, minutes) => snoozeReminder(id, minutes),
  findContacts,
  confirmAlert,
};
