# SPC Tool — Statistical Process Control

**Directory:** [`spc/`](../spc/)  
**Script:** [`spc.py`](../spc/spc.py)  
**Type:** Standalone Desktop Application  
**Framework:** Python 3 + Tkinter (Windows GUI)  

---

## Purpose

The SPC tool is a **desktop application** for real-time Statistical Process Control monitoring on the production floor. Operators enter measurements, and the tool plots X-bar / R charts, checks against control limits, and generates PDF reports.

---

## Features

| Feature | Description |
|---------|-------------|
| Data entry grid | 5 rows × 10 columns (5 samples × 10 subgroups) |
| Live chart update | X-bar and R charts update on each entry |
| Auto shift detection | Detects current shift (1st/2nd) from system clock |
| USL / LSL input | Operator sets specification limits |
| Control limits | Auto-calculated UCL/LCL from data |
| Out-of-control alerts | Sound alert when a point exceeds control limits |
| Cp / Cpk display | Process capability indices |
| PDF report export | Saves chart + stats to PDF file |
| Excel import | Load measurement data from `.xlsx` file |
| Edit mode | Toggle to correct individual cell values |
| Auto-timestamp | Records the time each subgroup column was entered |

---

## UI Layout

```
┌─────────────────────────────────────────────────────────┐
│          FACTORY SPC MONITORING DASHBOARD               │
│          [System Clock: HH:MM:SS  DD-MM-YYYY]           │
├─────────────────────────────────────────────────────────┤
│ Operator: [____]  Shift: [1st/2nd]  USL: [___] LSL:[___]│
├─────────────────────────────────────────────────────────┤
│        5×10 Measurement Entry Grid                      │
│  Row labels: Sample 1-5                                 │
│  Col labels: Subgroup 1-10 + Timestamp                  │
├─────────────────────────────────────────────────────────┤
│         X-bar Chart (Matplotlib)                        │
│         R Chart (Matplotlib)                            │
├─────────────────────────────────────────────────────────┤
│  [Add Column] [Clear] [Edit] [Import Excel] [Export PDF]│
│  X̄̄: XX.XX  R̄: X.XX  UCL: XX.XX  LCL: XX.XX           │
│  Cp: X.XX   Cpk: X.XX                                  │
└─────────────────────────────────────────────────────────┘
```

---

## Statistical Calculations

### Control Constants (for n=5 samples)
```
A2 = 0.577   (X-bar chart control limit factor)
D3 = 0.000   (R chart lower control limit factor)
D4 = 2.114   (R chart upper control limit factor)
```

### X-bar Chart
```
X̄̄  = Grand mean (mean of subgroup means)
UCL = X̄̄ + A2 × R̄
LCL = X̄̄ - A2 × R̄
```

### R Chart
```
R̄  = Mean of subgroup ranges
UCL = D4 × R̄
LCL = D3 × R̄  (= 0 for n ≤ 6)
```

### Process Capability
```
Cp  = (USL - LSL) / (6 × σ)
Cpk = min((USL - X̄̄) / (3σ), (X̄̄ - LSL) / (3σ))

where σ = R̄ / d2  (d2 = 2.326 for n=5)
```

### Capability Interpretation
| Cpk | Interpretation |
|-----|---------------|
| ≥ 1.67 | Excellent |
| 1.33 – 1.67 | Good |
| 1.00 – 1.33 | Adequate |
| < 1.00 | Poor — process improvement needed |

---

## Shift Auto-Detection

```python
def auto_shift(self):
    hour = datetime.datetime.now().hour
    if 6 <= hour < 14:
        return "1st Shift"
    else:
        return "2nd Shift"
```

---

## Out-of-Control Alerts

When any plotted point exceeds UCL or falls below LCL, the tool:
1. Highlights the point in red on the chart
2. Plays a Windows system sound (`winsound.MessageBeep`)
3. Shows a warning label on screen

---

## PDF Report Export

Using **ReportLab**:
- Company header
- Operator name, shift, date, USL/LSL
- Embedded X-bar and R chart images
- Summary statistics table (X̄̄, R̄, UCL, LCL, Cp, Cpk)

---

## Installation

```bash
cd spc
python -m venv venv
venv\Scripts\activate
pip install numpy pandas matplotlib reportlab scipy
python spc.py
```

---

## Related Files

- [SPC 11-2-2026.xlsx](<../references/SPC 11-2-2026.xlsx>) — Sample SPC data file
- [advanced_pareto_template.xlsx](../references/advanced_pareto_template.xlsx) — Pareto chart template for defect analysis

---

## Integration with ERP

The SPC tool is **currently standalone** (not integrated with Supabase). Future enhancement: auto-push Cp/Cpk data to the Quality module for part-specific process capability tracking.

