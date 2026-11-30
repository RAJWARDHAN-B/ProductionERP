# Employee Guide: How Your Attendance & Overtime (OT) is Calculated

This guide explains in plain language how the company's automated attendance system reads your biometric punches, determines if you are Present or Absent, tracks late arrivals, and calculates your Overtime (OT).

---

## 1. The Core Principle: Work Time vs. Overtime

Your work day is divided into two separate buckets: **Standard Shift Hours** (up to 8 hours) and **Overtime (OT) Hours**. 

The system uses a **Core End Time** (the exact time you hit your 8-hour mark) to separate these two buckets. 
* Any time you work *before* your 8-hour mark goes to your regular pay.
* Any time you work *after* your 8-hour mark goes straight into your Overtime pay.

### The Shift Windows
To prevent system errors, the software only looks for your punches during an active tracking window. This window opens **1 hour before your shift starts** and closes **3 hours after your shift ends**. The system ignores any cards swiped outside of this window.

* **1st Shift (07:00 to 19:00):** System looks for punches between **06:00 and 22:00**.
* **Evening Shift (19:00 to 07:00 next day):** System looks for punches between **18:00 and 10:00 the next morning**.
* **General Shift (09:00 to 17:30):** System looks for punches between **08:00 and 20:30**.

---

## 2. Standard Rules You Must Know

### The First & Last Punch Rule (Noise Filtering)
If you swipe your card multiple times a day (going to lunch, using the restroom, or swiping twice at the turnstile just to be sure), **don't worry**. The system automatically deletes all middle punches. It only records your **very first punch** of the day as your arrival, and your **very last punch** of the day as your departure.

### No Back-to-Back Shifts
Working consecutive shifts back-to-back is not allowed. Any card swipes found after your designated shift window closes (3 hours after your shift ends) are treated as unauthorized and are dropped by the system.

### The Minute-Level Rule (No Minimum Work Floor)
There is no minimum time requirement to be marked present. If you work for even **1 single minute**, the system marks you **Present** and calculates your exact pay for that minute. You will only be marked **Absent** if the system has zero logs for you that day.

### How Half Days Work
The computer will **never** automatically give you a "Half Day" status based on how many hours you worked. 
* If you work short hours, you are still marked **Present**, and you are paid for the exact minutes you spent on the floor.
* A **Half Day** status can only happen if you formally apply for a 1st Half or 2nd Half Leave through the ERP portal.

---

## 3. Real-World Examples (Every Scenario Covered)

Here is exactly how the system calculates different situations on the **1st Shift (07:00 to 19:00 | 8-hour mark is 15:00)**.

### Case A: The Perfect Day
* **Punches:** In at 07:00, Out at 19:00.
* **Calculation:** 8 hours of regular time (07:00 to 15:00) and 4 hours of OT (15:00 to 19:00).
* **System Result:** Status: **Present** | Regular Paid: **8 hours** | OT Paid: **4 hours** | Infractions: **None**.

### Case B: Arriving Late, Leaving on Time (Asymmetrical Pay Rule)
* **Punches:** In at 09:00 (2 hours late), Out at 19:00.
* **Calculation:** 
  * Your standard window stops at 15:00. From 09:00 to 15:00 is 6 hours of regular time.
  * Your OT window starts at 15:00. From 15:00 to 19:00 is 4 hours of OT.
* **System Result:** Status: **Present** | Regular Paid: **6 hours** | OT Paid: **4 hours** | Infractions: **Late Mark Active (120 minutes late)**.
* *Note: Your late arrival does not cancel out or reduce your OT pay. You receive your full 4 hours of OT.*

### Case C: The Short Work Day (The Minute-Level Rule)
* **Punches:** In at 07:00, Out at 07:45 (Works only 45 minutes total).
* **Calculation:** You worked 45 minutes inside the standard hours window and 0 minutes in OT.
* **System Result:** Status: **Present** | Regular Paid: **45 minutes (0.75 hours)** | OT Paid: **0 hours** | Infractions: **Early Going Mark Active (Left 7 hours 15 minutes early)**.

### Case D: The Pure Overtime Day (Coming in for OT only)
* **Punches:** In at 15:00, Out at 19:00. (Missed the regular core shift entirely).
* **Calculation:** You worked 0 minutes inside the standard hours window, but you worked 4 full hours inside the OT window.
* **System Result:** Status: **Present** | Regular Paid: **0 hours** | OT Paid: **4 hours** | Infractions: **None** (Infraction tracking is skipped because you did not work the standard window).

### Case E: Part Regular, Part Overtime (Very Short Hours)
* **Punches:** In at 14:15, Out at 15:15.
* **Calculation:** You worked 45 minutes before the 15:00 mark (Regular Time) and 15 minutes after the 15:00 mark (Overtime).
* **System Result:** Status: **Present** | Regular Paid: **45 minutes (0.75 hours)** | OT Paid: **15 minutes (0.25 hours)** | Infractions: **Late Mark Active & Early Going Mark Active**.

### Case F: Approved Half-Day Leave with a Late Arrival
* **Situation:** You have an approved "1st Half Leave" (covers 07:00 to 11:00). You are supposed to start working at exactly 11:00.
* **Punches:** In at 11:05, Out at 15:00.
* **Calculation:** The system shifts your start time to 11:00 because of your leave. You arrived at 11:05, which makes you 5 minutes late. You worked from 11:05 to 15:00 (3 hours and 55 minutes).
* **System Result:** Status: **Present (with Approved 1st Half Leave)** | Regular Paid: **3 hours 55 minutes** | OT Paid: **0 hours** | Infractions: **Late Mark Active (5 minutes late)**.

---

## 4. Troubleshooting & Punch Issues

### What happens if I forget to swipe my card?
* **If you only swipe once (e.g., Punch In at 07:00, but forget to punch out):** The system cannot calculate duration with a single timestamp. It will automatically flag the day as **Absent** with a `Missing Punch Anomaly`. You must submit a regularization request in the ERP portal.
* **If you don't swipe at all:** The system flags the day as **Absent** with a `No Logs Anomaly`. You must apply for manual attendance or link it to a leave quota.

### Bypassing Late Marks via Regularization
If your supervisor manually regularizes your punches (for instance, if you were on official outdoor duty or the machine broke), the system recalculates your hours based on the approved times. **All late arrival and early departure penalties for that day are completely wiped out.**