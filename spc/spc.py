import tkinter as tk
from tkinter import messagebox, filedialog
import numpy as np
import pandas as pd
from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg
from matplotlib.figure import Figure
import datetime
import os
import winsound
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import inch
from scipy.stats import norm

class SPCFactory:

    def __init__(self, root):
        self.root = root
        self.root.title("FACTORY SPC CONTROL SYSTEM")
        self.root.geometry("1600x1000")
        self.root.configure(bg="#111111")

        self.rows = 5
        self.cols = 10
        self.current_col = 0
        self.timestamps = [""] * self.cols
        self.edit_mode = False

        self.create_ui()
        self.update_clock()

    # ========================= UI =========================

    def create_ui(self):

        header = tk.Frame(self.root, bg="black")
        header.pack(fill="x")

        tk.Label(header,
                 text="FACTORY SPC MONITORING DASHBOARD",
                 font=("Segoe UI", 22, "bold"),
                 fg="#00ffaa",
                 bg="black").pack(pady=10)

        self.clock_label = tk.Label(header,
                                    font=("Segoe UI", 16),
                                    fg="white",
                                    bg="black")
        self.clock_label.pack()

        # Operator Panel
        info = tk.Frame(self.root, bg="#111111")
        info.pack(pady=10)

        tk.Label(info, text="Operator:", fg="white", bg="#111111").grid(row=0, column=0)
        self.operator_entry = tk.Entry(info)
        self.operator_entry.grid(row=0, column=1)

        tk.Label(info, text="Shift:", fg="white", bg="#111111").grid(row=0, column=2)
        self.shift_var = tk.StringVar(value=self.auto_shift())
        tk.Label(info, textvariable=self.shift_var,
                 fg="#00ffaa", bg="#111111").grid(row=0, column=3)

        tk.Label(info, text="USL:", fg="white", bg="#111111").grid(row=0, column=4)
        self.usl_entry = tk.Entry(info, width=8)
        self.usl_entry.grid(row=0, column=5)

        tk.Label(info, text="LSL:", fg="white", bg="#111111").grid(row=0, column=6)
        self.lsl_entry = tk.Entry(info, width=8)
        self.lsl_entry.grid(row=0, column=7)

        # Data Grid
        grid = tk.Frame(self.root, bg="#111111")
        grid.pack(pady=15)

        self.entries = []
        self.time_labels = []

        for r in range(self.rows):
            row_entries = []
            for c in range(self.cols):
                e = tk.Entry(grid, width=8,
                             font=("Segoe UI", 12),
                             justify="center")

                e.grid(row=r, column=c, padx=4, pady=4)

                if c != 0:
                    e.config(state="disabled")

                e.bind("<Control-v>", self.handle_paste)
                row_entries.append(e)
            self.entries.append(row_entries)

        # Timestamp row
        for c in range(self.cols):
            lbl = tk.Label(grid, text="", fg="orange",
                           bg="#111111", font=("Segoe UI", 9))
            lbl.grid(row=self.rows, column=c)
            self.time_labels.append(lbl)

        # KPI Panel
        kpi = tk.Frame(self.root, bg="#111111")
        kpi.pack(pady=10)

        self.xbar_label = self.create_kpi(kpi, "X̄")
        self.rbar_label = self.create_kpi(kpi, "R̄")
        self.cp_label = self.create_kpi(kpi, "Cp")
        self.cpk_label = self.create_kpi(kpi, "Cpk")

        self.zbench_label = self.create_kpi(kpi, "Z Bench")
        self.sigma_label = self.create_kpi(kpi, "Sigma Level")
        self.dpmo_label = self.create_kpi(kpi, "DPMO")

        # Buttons
        btn = tk.Frame(self.root, bg="#111111")
        btn.pack(pady=10)

        tk.Button(btn, text="SUBMIT SAMPLE",
                  command=self.submit_data,
                  bg="#00aa00", fg="white").pack(side="left", padx=10)

        tk.Button(btn, text="EDIT LAST",
                  command=self.enable_edit,
                  bg="#ffaa00", fg="black").pack(side="left", padx=10)

        tk.Button(btn, text="EXPORT PDF",
                  command=self.export_pdf,
                  bg="#0044aa", fg="white").pack(side="left", padx=10)

        tk.Button(btn, text="EXPORT EXCEL",
                  command=self.export_excel,
                  bg="#aa5500", fg="white").pack(side="left", padx=10)

        # Graphs
        self.fig = Figure(figsize=(14, 6), dpi=100)
        self.ax1 = self.fig.add_subplot(131)
        self.ax2 = self.fig.add_subplot(132)
        self.ax3 = self.fig.add_subplot(133)

        self.canvas = FigureCanvasTkAgg(self.fig, master=self.root)
        self.canvas.draw()
        self.canvas.get_tk_widget().pack()

        # Gauge
        self.gauge_fig = Figure(figsize=(6, 2), dpi=100)
        self.gauge_ax = self.gauge_fig.add_subplot(111)

        self.gauge_canvas = FigureCanvasTkAgg(self.gauge_fig, master=self.root)
        self.gauge_canvas.draw()
        self.gauge_canvas.get_tk_widget().pack()

    # ========================= CLOCK =========================

    def update_clock(self):
        now = datetime.datetime.now()
        self.clock_label.config(text=now.strftime("%Y-%m-%d  %H:%M:%S"))
        self.root.after(1000, self.update_clock)

    def auto_shift(self):
        hour = datetime.datetime.now().hour
        if 6 <= hour < 14:
            return "A"
        elif 14 <= hour < 22:
            return "B"
        else:
            return "C"

    # ========================= KPI =========================

    def create_kpi(self, parent, title):
        frame = tk.Frame(parent, bg="#222222", bd=2, relief="ridge")
        frame.pack(side="left", padx=20)

        tk.Label(frame, text=title,
                 fg="white", bg="#222222").pack()

        label = tk.Label(frame,
                         text="--",
                         font=("Segoe UI", 18, "bold"),
                         fg="white",
                         bg="#222222")
        label.pack(padx=20, pady=10)
        return label

    # ========================= SUBMIT =========================

    def submit_data(self):

        if self.operator_entry.get() == "":
            messagebox.showerror("Error", "Enter operator name")
            return

        col_vals = []
        for r in range(self.rows):
            val = self.entries[r][self.current_col].get()
            if val == "":
                messagebox.showwarning("Incomplete", "Fill all 5 values.")
                return
            col_vals.append(float(val))

        # Lock timestamp
        timestamp = datetime.datetime.now().strftime("%H:%M:%S")
        self.timestamps[self.current_col] = timestamp
        self.time_labels[self.current_col].config(text=timestamp)

        # Lock column
        for r in range(self.rows):
            self.entries[r][self.current_col].config(state="disabled")

        self.current_col += 1

        if self.current_col < self.cols:
            for r in range(self.rows):
                self.entries[r][self.current_col].config(state="normal")

        self.update_system()

    # ========================= EDIT =========================

    def enable_edit(self):
        if self.current_col == 0:
            return

        edit_col = self.current_col - 1

        for r in range(self.rows):
            self.entries[r][edit_col].config(state="normal")

        self.current_col = edit_col
        self.edit_mode = True

    # ========================= UPDATE SYSTEM =========================

    def update_system(self):

        data = []

        for c in range(self.current_col):
            col = []
            for r in range(self.rows):
                col.append(float(self.entries[r][c].get()))
            data.append(col)

        if len(data) == 0:
            return

        data = np.array(data)

        means = np.mean(data, axis=1)
        ranges = np.ptp(data, axis=1)

        xbar = np.mean(means)
        rbar = np.mean(ranges)
        std = np.std(data.flatten(), ddof=1)

        if std == 0:
            return

        USL = float(self.usl_entry.get())
        LSL = float(self.lsl_entry.get())

        Cp = (USL - LSL) / (6 * std)
        Cpk = min((USL - xbar),
                  (xbar - LSL)) / (3 * std)

        # -------- Six Sigma Calculations --------

        Zbench = min((USL - xbar) / std,
                     (xbar - LSL) / std)

        Sigma_level = Zbench - 1.5  # Industry shift

        dpmo = (1 - norm.cdf(Zbench)) * 1_000_000

        self.xbar_label.config(text=f"{xbar:.3f}")
        self.rbar_label.config(text=f"{rbar:.3f}")
        self.cp_label.config(text=f"{Cp:.3f}")
        self.cpk_label.config(text=f"{Cpk:.3f}")
        self.zbench_label.config(text=f"{Zbench:.3f}")
        self.sigma_label.config(text=f"{Sigma_level:.3f}")
        self.dpmo_label.config(text=f"{dpmo:,.0f}")

        # Highlight
        color = "red" if Cpk < 1 else "#00ff00"
        self.cpk_label.config(fg=color)

        if Cpk < 1:
            winsound.Beep(1500, 600)

        # Charts
        self.ax1.clear()
        self.ax1.plot(means, marker="o")
        self.ax1.set_title("X̄ Chart")

        self.ax2.clear()
        self.ax2.plot(ranges, marker="o")
        self.ax2.set_title("R Chart")

        self.ax3.clear()
        self.ax3.hist(data.flatten(), bins=5)
        self.ax3.set_title("Histogram")

        self.canvas.draw()
        self.draw_gauge(Cpk)

    # ========================= GAUGE =========================

    def draw_gauge(self, value):

        self.gauge_ax.clear()
        self.gauge_ax.barh(0, 2.5)
        self.gauge_ax.plot(value, 0, marker="o", markersize=18)
        self.gauge_ax.set_xlim(0, 2.5)
        self.gauge_ax.set_yticks([])
        self.gauge_ax.set_title("Cpk Gauge")
        self.gauge_canvas.draw()

    # ========================= EXPORT =========================

    def export_pdf(self):

        filename = "SPC_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + ".pdf"

        file = filedialog.asksaveasfilename(defaultextension=".pdf",
                                            initialfile=filename)
        if not file:
            return

        doc = SimpleDocTemplate(file)
        elements = []
        styles = getSampleStyleSheet()

        if os.path.exists("logo.png"):
            elements.append(Image("logo.png", width=2*inch,
                                  height=1*inch))

        elements.append(Paragraph("Factory SPC Report", styles["Heading1"]))
        elements.append(Spacer(1, 20))
        elements.append(Paragraph(f"Operator: {self.operator_entry.get()}",
                                  styles["Normal"]))
        elements.append(Paragraph(f"Shift: {self.shift_var.get()}",
                                  styles["Normal"]))

        doc.build(elements)
        messagebox.showinfo("Saved", "PDF Exported")

    def export_excel(self):

        filename = "SPC_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S") + ".xlsx"

        file = filedialog.asksaveasfilename(defaultextension=".xlsx",
                                            initialfile=filename)
        if not file:
            return

        data = []

        for c in range(self.current_col):
            col = []
            for r in range(self.rows):
                col.append(self.entries[r][c].get())
            col.append(self.timestamps[c])
            data.append(col)

        df = pd.DataFrame(data)
        df.to_excel(file, index=False)
        messagebox.showinfo("Saved", "Excel Exported")

    # ========================= PASTE =========================

    def handle_paste(self, event):
        clipboard = self.root.clipboard_get()
        values = clipboard.split()

        for i in range(min(self.rows, len(values))):
            self.entries[i][self.current_col].delete(0, tk.END)
            self.entries[i][self.current_col].insert(0, values[i])

        return "break"


if __name__ == "__main__":
    root = tk.Tk()
    app = SPCFactory(root)
    root.mainloop()