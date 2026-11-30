import tkinter as tk
from tkinter import ttk, messagebox, filedialog
from tkinter.constants import LEFT

from tkcalendar import DateEntry
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, Border, Side
from PIL import Image, ImageTk
import os
from openpyxl.drawing.image import Image as XLImage

NO_SELECT = "No Select"

# ================= ROOT =================
root = tk.Tk()
root.title("Daily Production Report")
root.geometry("1400x800")
root.configure(bg="#eef2f5")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
selected_item = None

# ================= DATA =================
machine_numbers = list(range(1, 26))

operators = [
    "Ranjit","Nimbalkar","Khogen","Santosh","Katkar","Ravi","Kapil",
    "Vishwajit","Hasnain","Raju","Ghorpade","Ghadshi","Sanjit","Vikas","Ratan Mandi"
]

part_data = {
"B001-027 Aoy":("260112SE502",600),
"371548-B":("260107UY600",200),
"35752-D":("260112SE502",150),
"0647-019 Aoy":("251125SE293",420),
"674-019s":("251217UY498",150),
"2022840":("251114UY400",70),
"2022045":("251114UY400",108),
"B001-19aoy":("260105SE300",600),
"572112":("572112",150),
"2021992":("260105SE400",108),
"57654-C":("260105SE340",150),
"5430":("250823SE350",150),
"2202380":("251205SE597",100),
"32001-00-00":("251228SE340",120),
"A-025759-015F":("260125ACC1150",200),
}

# ---- Absent operators master list ----
ABSENT_OPERATORS = [
    "Ranjit","Nimbalkar","Khogen","Santosh","Katkar",
    "Ravi","Kapil","Vishwajit","Hasnain","Raju",
    "Ghorpade","Ghadshi","Sanjit","Vikas","Ratan Mandi"
]


absent_selected = ["", "", "", "", ""]


# ================= HEADER =================
header = tk.Frame(root, bg="#f4f6f8", height=110)
header.pack(fill="x")

logo_img = Image.open(os.path.join(BASE_DIR, "GABRIL-LOGO.png"))
logo_img = logo_img.resize((120, 90), Image.LANCZOS)
logo = ImageTk.PhotoImage(logo_img)

tk.Label(header, image=logo, bg="#f4f6f8").pack(side="left", padx=20)

tk.Label(
    header,
    text="GABRIL INDUSTRIES PVT. LTD.",
    font=("Segoe UI", 22, "bold"),
    bg="#f4f6f8"
).pack(anchor="n")

tk.Label(
    header,
    text="Daily Production Report",
    font=("Segoe UI", 14),
    bg="#f4f6f8"
).pack()


# ================= VARIABLES =================
def validate_available_hours(*args):
    try:
        hrs = float(available_hr_var.get())

        if hrs > 12:
            messagebox.showerror(
                "Invalid Entry",
                "Available Hours cannot exceed 12.\n\n"
                "A shift has maximum 12 working hours."
            )
            available_hr_var.set("12")
    except:
        pass
    available_hr_var.trace_add("write", validate_available_hours)
shift_var = tk.StringVar(value=NO_SELECT)
machine_var = tk.StringVar(value=NO_SELECT)
part_var = tk.StringVar(value=NO_SELECT)
barcode_var = tk.StringVar()
prod_hr_var = tk.StringVar()
actual_prod_var = tk.StringVar()
operator_var = tk.StringVar(value=NO_SELECT)
actual_prod_var = tk.StringVar()
output_time_var = tk.StringVar()
util_var = tk.StringVar()

available_hr_var = tk.StringVar(value="12")
why_var = tk.StringVar(value=NO_SELECT)

rejection_var = tk.StringVar()
end_piece_var = tk.StringVar()
actual_output_var = tk.StringVar()
utilization_var = tk.StringVar()

maintenance_var = tk.StringVar(value=NO_SELECT)
tooling_var = tk.StringVar(value=NO_SELECT)
action_var = tk.StringVar(value=NO_SELECT)

absent_var = tk.StringVar(value=NO_SELECT)
additional_remark_var = tk.StringVar()
machine_status_var = tk.StringVar()
available_hr_var.trace_add("write", validate_available_hours)

# ================= LOGIC =================
def validate_prod_hr(*args):
    try:
        part = part_var.get()
        if part not in part_data:
            return

        max_ph = part_data[part][1]
        entered = float(prod_hr_var.get())

        if entered > max_ph:
            messagebox.showerror(
                "Invalid Entry",
                f"Prod/Hr exceeds standard limit!\n\n"
                f"Maximum allowed for {part} = {max_ph}"
            )
            prod_hr_var.set(str(max_ph))
    except:
        pass
def validate_available_hours(*args):
    try:
        hrs = float(available_hr_var.get())

        if hrs > 12:
            messagebox.showerror(
                "Invalid Entry",
                "Available Hours cannot exceed 12.\n\n"
                "A shift has maximum 12 working hours."
            )
            available_hr_var.set("12")
    except:
        pass

def validate_actual_production(*args):
    try:
        part = part_var.get()
        if part not in part_data:
            return

        max_ph = float(prod_hr_var.get())
        avail_hrs = float(available_hr_var.get())
        max_qty = max_ph * avail_hrs

        entered = float(actual_prod_var.get())

        if entered > max_qty:
            messagebox.showerror(
                "Invalid Entry",
                f"Actual Production exceeds maximum capacity!\n\n"
                f"Maximum allowed = {int(max_qty)}"
            )
            actual_prod_var.set(str(int(max_qty)))
    except:
        pass
    prod_hr_var.trace_add("write", validate_prod_hr)
    actual_prod_var.trace_add("write", validate_actual_production)
    available_hr_var.trace_add("write", validate_actual_production)
def refresh_absent_list(event=None):
    if 'absent_listbox' not in globals():
        return

    current_operator = operator_var.get()

    selected = set(absent_listbox.get(i) for i in absent_listbox.curselection())

    absent_listbox.delete(0, tk.END)

    for name in ABSENT_OPERATORS:
        if name != current_operator:
            absent_listbox.insert(tk.END, name)
            if name in selected:
                absent_listbox.selection_set(tk.END)

def calculate_output_and_util():
    try:
        actual_qty = float(actual_prod_var.get())
        prod_per_hr = float(prod_hr_var.get())
        avail_hrs = float(available_hr_var.get())

        # ---- OUTPUT TIME ----
        if prod_per_hr > 0:
            total_hours = actual_qty / prod_per_hr
            hrs = int(total_hours)
            mins = int((total_hours - hrs) * 60)
            output_time_var.set(f"{hrs}h {mins}m")
        else:
            output_time_var.set("0h 0m")

        # ---- UTILIZATION % ----
        if avail_hrs > 0:
            util = (total_hours / avail_hrs) * 100
            util_var.set(f"{util:.2f}")
        else:
            util_var.set("0")

    except:
        output_time_var.set("")
        util_var.set("")

def get_absent_text():
    selected = [absent_listbox.get(i) for i in absent_listbox.curselection()]
    return ", ".join(selected)

def part_selected(event=None):
    if part_var.get() in part_data:
        b, p = part_data[part_var.get()]
        barcode_var.set(b)
        prod_hr_var.set(p)      # standard Prod/Hr
        validate_actual_production()

def calculate_output(*args):
    try:
        ap = float(actual_prod_var.get())
        ph = float(prod_hr_var.get())
        ah = float(available_hr_var.get())

        out = ap / ph
        actual_output_var.set(f"{out:.2f}")
        utilization_var.set(f"{(out/ah)*100:.2f}")
    except:
        actual_output_var.set("")
        utilization_var.set("")

actual_prod_var.trace_add("write", calculate_output)
available_hr_var.trace_add("write", calculate_output)

# ===== WHY SHOW / HIDE LOGIC (ONLY CHANGE) =====
def toggle_why(*args):
    try:
        ah = float(available_hr_var.get())
        if ah < 12:
            why_label.grid()
            why_combo.grid()
        else:
            why_var.set(NO_SELECT)
            why_label.grid_remove()
            why_combo.grid_remove()
    except:
        pass

available_hr_var.trace_add("write", toggle_why)

def build_remarks():
    r = []

    if maintenance_var.get() != NO_SELECT:
        r.append("Maintenance: " + maintenance_var.get())

    if tooling_var.get() != NO_SELECT:
        r.append("Tooling: " + tooling_var.get())

    if action_var.get() != NO_SELECT:
        r.append("Action Taken: " + action_var.get())

    return " | ".join(r)


# ================= TOTAL / AVG =================
def recalc_totals():
    total_prod_hr = 0
    total_actual_prod = 0
    util_list = []
    output_list = []

    for r in table.get_children():
        v = table.item(r)["values"]
        try:
            total_prod_hr += float(v[5])
            total_actual_prod += float(v[6])
            output_list.append(float(v[12]))
            util_list.append(float(v[13]))
        except:
            pass

    total_ph_lbl.config(text=f"{total_prod_hr:.2f}")
    total_ap_lbl.config(text=f"{total_actual_prod:.2f}")
    avg_out_lbl.config(text=f"{sum(output_list)/len(output_list):.2f}" if output_list else "0")
    avg_util_lbl.config(text=f"{sum(util_list)/len(util_list):.2f}" if util_list else "0")

# ================= BUTTON LOGIC =================
def submit():
    global selected_item
    data = (
        date_entry.get(),
        shift_var.get(),
        machine_var.get(),
        part_var.get(),
        barcode_var.get(),
        prod_hr_var.get(),
        actual_prod_var.get(),
        operator_var.get(),
        available_hr_var.get(),
        why_var.get(),
        rejection_var.get(),
        end_piece_var.get(),
        actual_output_var.get(),
        utilization_var.get(),
        machine_status_var.get(),  # ✅ NEW COLUMN
        build_remarks()
    )

    if selected_item:
        table.item(selected_item, values=data)
        selected_item = None
    else:
        table.insert("", "end", values=data)

    recalc_totals()
    messagebox.showinfo("Success", "Submitted successfully 😄")
def edit_row():
    global selected_item
    sel = table.selection()
    if not sel:
        return
    selected_item = sel[0]
    v = table.item(sel[0])["values"]

    date_entry.set_date(v[0])
    shift_var.set(v[1])
    machine_var.set(v[2])
    part_var.set(v[3])
    barcode_var.set(v[4])
    prod_hr_var.set(v[5])
    actual_prod_var.set(v[6])
    operator_var.set(v[7])
    available_hr_var.set(v[8])
    why_var.set(v[9])
    rejection_var.set(v[10])
    end_piece_var.set(v[11])
    absent_listbox.selection_clear(0, tk.END)


def delete_row():
    sel = table.selection()
    if sel and messagebox.askyesno("Confirm","Delete selected row?"):
        table.delete(sel[0])
        recalc_totals()
def export_excel():
    import os
    from tkinter import messagebox, filedialog
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, Border, Side
    from openpyxl.drawing.image import Image as XLImage
    from datetime import datetime

    # ================= SAVE PATH =================
    path = filedialog.askdirectory()
    if not path:
        return

    # ================= WORKBOOK =================
    wb = Workbook()
    ws = wb.active
    ws.title = "Daily Production"

    # ================= STYLES =================
    thin = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin"),
    )
    center = Alignment(horizontal="center", vertical="center", wrap_text=True)
    bold = Font(bold=True)

    # ================= LOGO =================
    logo_path = os.path.join(BASE_DIR, "GABRIL-LOGO.png")
    if os.path.exists(logo_path):
        img = XLImage(logo_path)
        img.width = 220
        img.height = 70
        ws.add_image(img, "A1")

    # ================= MAIN HEADER =================
    ws.merge_cells("B1:K1")
    ws["B1"] = "GABRIL INDUSTRIES PVT. LTD."
    ws["B1"].font = Font(bold=True, size=14)
    ws["B1"].alignment = center

    ws.merge_cells("B2:K2")
    ws["B2"] = "DAILY PRODUCTION REPORT"
    ws["B2"].font = Font(bold=True, size=12)
    ws["B2"].alignment = center

    for r in (1, 2):
        for c in range(2, 12):
            ws.cell(r, c).border = thin

    # ================= DOC BOX =================
    ws.merge_cells("L1:M1")
    ws.merge_cells("L2:M2")
    ws.merge_cells("L3:M3")

    ws["L1"] = "Doc No : GIPL/PROD/F/22"
    ws["L2"] = f"Date : {date_entry.get()}"
    ws["L3"] = f"Shift : {shift_var.get()}"

    for r in range(1, 4):
        for c in range(12, 14):
            ws.cell(r, c).border = thin
            ws.cell(r, c).alignment = center
            ws.cell(r, c).font = Font(size=9)

    # ================= TABLE HEADER =================
    start_row = 5
    headers = [
        "M/C No", "Part No", "Barcode No", "Prod/Hr",
        "Actual Production", "Operator Name",
        "Available M/C Hrs", "Rejection", "End Pieces",
        "Machine Utilization %", "Actual Output Hrs",
        "Remark", "Machine Status"
    ]

    for col, h in enumerate(headers, 1):
        cell = ws.cell(start_row, col)
        cell.value = h
        cell.font = bold
        cell.alignment = center
        cell.border = thin
        ws.column_dimensions[chr(64 + col)].width = 18

    # ================= DATA ROWS (CORRECTED) =================
    rows = table.get_children()

    for i in range(25):
        r = start_row + 1 + i
        if i < len(rows):
            v = table.item(rows[i])["values"]
            data = [
                v[2],  # M/C No
                v[3],  # Part No
                v[4],  # Barcode No
                v[5],  # Prod/Hr
                v[6],  # Actual Production
                v[7],  # Operator Name
                v[8],  # Available M/C Hrs
                v[10],  # Rejection
                v[11],  # End Pieces
                v[13],  # Machine Utilization %
                v[12],  # Actual Output Hrs
                v[15],  # Remark  ✅ ONLY HERE
                v[14],  # Machine Status ✅ ONLY HERE
            ]
        else:
            data = [""] * 13

        for c, val in enumerate(data, 1):
            cell = ws.cell(r, c)
            cell.value = val
            cell.alignment = center
            cell.border = thin

    # ================= TOTAL / AVERAGE =================
    total_row = start_row + 26
    avg_row = total_row + 1

    ws.merge_cells(start_row=total_row, start_column=1, end_row=total_row, end_column=3)
    ws["A" + str(total_row)] = "TOTAL"
    ws["A" + str(total_row)].font = bold
    ws["D" + str(total_row)] = total_ph_lbl.cget("text")
    ws["E" + str(total_row)] = total_ap_lbl.cget("text")

    ws.merge_cells(start_row=avg_row, start_column=1, end_row=avg_row, end_column=3)
    ws["A" + str(avg_row)] = "AVERAGE"
    ws["A" + str(avg_row)].font = bold
    ws["J" + str(avg_row)] = avg_util_lbl.cget("text")
    ws["K" + str(avg_row)] = avg_out_lbl.cget("text")

    for r in (total_row, avg_row):
        for c in range(1, 14):
            ws.cell(r, c).border = thin
            ws.cell(r, c).alignment = center

    # ================= ADDITIONAL REMARK =================
    add_row = avg_row + 2
    ws.merge_cells(start_row=add_row, start_column=1, end_row=add_row, end_column=4)
    ws.merge_cells(start_row=add_row, start_column=5, end_row=add_row, end_column=13)

    ws["A" + str(add_row)] = "ADDITIONAL REMARK"
    ws["A" + str(add_row)].font = bold
    ws["E" + str(add_row)] = additional_remark_var.get()

    for c in range(1, 14):
        ws.cell(add_row, c).border = thin

    # ================= ABSENT =================
    selected_absent = [absent_listbox.get(i) for i in absent_listbox.curselection()]
    absent_text = ", ".join(selected_absent) if selected_absent else "NIL"

    absent_row = add_row + 1
    ws.merge_cells(start_row=absent_row, start_column=1, end_row=absent_row, end_column=4)
    ws.merge_cells(start_row=absent_row, start_column=5, end_row=absent_row, end_column=13)

    ws["A" + str(absent_row)] = "ABSENT"
    ws["A" + str(absent_row)].font = bold
    ws["E" + str(absent_row)] = absent_text
    ws["E" + str(absent_row)].alignment = Alignment(wrap_text=True)

    for c in range(1, 14):
        ws.cell(absent_row, c).border = thin

    # ================= SIGN =================
    sign_row = absent_row + 2
    ws.merge_cells(start_row=sign_row, start_column=1, end_row=sign_row, end_column=6)
    ws.merge_cells(start_row=sign_row, start_column=7, end_row=sign_row, end_column=13)

    ws["A" + str(sign_row)] = "SHIFT INCHARGE SIGN"
    ws["G" + str(sign_row)] = "PRODUCTION INCHARGE"

    for c in range(1, 14):
        ws.cell(sign_row, c).border = thin

    # ================= SAVE =================
    filename = f"Daily_Production_Report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    file_path = os.path.join(path, filename)

    wb.save(file_path)
    messagebox.showinfo("Success", f"Excel downloaded successfully ✅\n{file_path}")

# ================= FORM =================
form = ttk.Frame(root)
form.pack(pady=10)

date_entry = DateEntry(form, date_pattern="dd/mm/yyyy")

fields = [
    ("Date",date_entry),
    ("Shift",ttk.Combobox(form,textvariable=shift_var,values=[NO_SELECT,"1st","2nd"],state="readonly")),
    ("Machine No",ttk.Combobox(form,textvariable=machine_var,values=[NO_SELECT]+machine_numbers,state="readonly")),
    ("Operator",ttk.Combobox(form,textvariable=operator_var,values=[NO_SELECT]+operators,state="readonly")),
    ("Part No",ttk.Combobox(form,textvariable=part_var,values=[NO_SELECT]+list(part_data),state="editable")),
    ("Barcode",ttk.Entry(form,textvariable=barcode_var,state="editable")),
    ("Prod/Hr",ttk.Entry(form,textvariable=prod_hr_var,state="editable")),
    ("Available Hrs",ttk.Entry(form,textvariable=available_hr_var)),
    ("Actual Prod",ttk.Entry(form, textvariable=actual_prod_var)),
    ("Actual Output", actual_output_entry := ttk.Entry(form, textvariable=actual_output_var,state="readonly")),
    ("Rejection",ttk.Entry(form,textvariable=rejection_var)),
    ("End Pieces",ttk.Entry(form,textvariable=end_piece_var)),
    ("Util %",ttk.Entry(form,textvariable=utilization_var,state="readonly")),

]

fields[4][1].bind("<<ComboboxSelected>>", part_selected)

for i,(l,w) in enumerate(fields):
    ttk.Label(form,text=l).grid(row=i//2,column=(i%2)*2,padx=8,pady=4,sticky="e")
    w.grid(row=i//2,column=(i%2)*2+1,padx=8,pady=4,sticky="w")

# ===== WHY FIELD (HIDDEN INITIALLY) =====
# ===== WHY (only visible when Available Hrs < 12) =====
why_label = ttk.Label(form, text="WHY", font=("Segoe UI", 9, "bold"))

why_combo = ttk.Combobox(
    form,
    textvariable=why_var,
    values=[NO_SELECT, "WH1Breakdown", "WH2Power Cut", "WH3No Operator", "WH4Material Issue"],
    state="readonly",
    width=22
)

# place but keep hidden initially
why_label.grid(row=7, column=2, padx=8, pady=4, sticky="e")
why_combo.grid(row=7, column=3, padx=8, pady=4, sticky="w")

why_label.grid_remove()
why_combo.grid_remove()


# ================= REMARKS =================
third = ttk.Frame(form)
third.grid(row=0,column=4,rowspan=8,padx=30,sticky="nw")

ttk.Label(
    third,
    text="REMARKS",
    font=("Segoe UI", 11, "bold")
).pack(anchor="w", pady=(0,10))

ttk.Label(third, text="Maintenance", font=("Segoe UI", 9, "bold")).pack(anchor="w")
...
ttk.Combobox(third,textvariable=maintenance_var,
             values=[NO_SELECT,"MA01 Coolant","Motor","Oil"],
             state="readonly").pack(fill="x", pady=3)
ttk.Label(third, text="Tooling", font=("Segoe UI", 9, "bold")).pack(anchor="w")
...
ttk.Combobox(third,textvariable=tooling_var,
             values=[NO_SELECT,"Tool Change","Setting"],
             state="readonly").pack(fill="x", pady=3)
ttk.Label(third, text="Action Taken", font=("Segoe UI", 9, "bold")).pack(anchor="w")
...
ttk.Combobox(third,textvariable=action_var,
             values=[NO_SELECT,"Adjusted","Replaced"],
             state="readonly").pack(fill="x", pady=3)
ttk.Label(third, text="Machine Status", font=("Segoe UI", 9, "bold")).pack(anchor="w", pady=(6,0))

ttk.Entry(
    third,
    textvariable=machine_status_var
).pack(fill="x", pady=3)

ttk.Label(third, text="Absent Operators").pack(anchor="w", pady=(6, 0))

absent_listbox = tk.Listbox(
    third,
    selectmode="multiple",
    height=5,
    exportselection=False
)
absent_listbox.pack(fill="x", pady=3)

for name in ABSENT_OPERATORS:
    absent_listbox.insert("end", name)
ttk.Label(third, text="Additional Remark", font=("Segoe UI", 9, "bold")).pack(anchor="w", pady=(8,0))

ttk.Entry(
    third,
    textvariable=additional_remark_var
).pack(fill="x", pady=3)

("Operator",ttk.Combobox(form,textvariable=operator_var,values=[NO_SELECT]+operators,state="readonly")),
operator_cb = fields[3][1]
operator_cb.bind("<<ComboboxSelected>>", refresh_absent_list)
refresh_absent_list()

# ================= BUTTONS =================
btns = ttk.Frame(root)
btns.pack(pady=10)

ttk.Button(btns,text="✅ Submit 😄",command=submit).pack(side="left",padx=6)
ttk.Button(btns,text="✏ Edit",command=edit_row).pack(side="left",padx=6)
ttk.Button(btns,text="🗑 Delete",command=delete_row).pack(side="left",padx=6)
ttk.Button(btns,text="⬇ Download Excel",command=export_excel).pack(side="left",padx=6)



# ================= TABLE =================
table_frame = ttk.Frame(root)
table_frame.pack(fill="both",expand=True,padx=10)

cols = [
    "Date","Shift","Machine","Part","Barcode","Prod/Hr",
    "Actual Production","Operator","Available Hrs","WHY",
    "Rejection","End","Actual Output","Util %",
    "Machine Status",   # ✅ NEW
    "Remarks"
]

table = ttk.Treeview(table_frame,columns=cols,show="headings")
for c in cols:
    table.heading(c,text=c)
    table.column(c,width=115,anchor="center")


table.pack(fill="both",expand=True)

# ================= TOTAL BAR =================
totals = ttk.Frame(root)
totals.pack(fill="x", padx=10, pady=6)

ttk.Label(totals,text="TOTAL Prod/Hr:",font=("Segoe UI",10,"bold")).pack(side="left")
total_ph_lbl = ttk.Label(totals,text="0")
total_ph_lbl.pack(side="left",padx=10)

ttk.Label(totals,text="TOTAL Actual Production:",font=("Segoe UI",10,"bold")).pack(side="left")
total_ap_lbl = ttk.Label(totals,text="0")
total_ap_lbl.pack(side="left",padx=10)

ttk.Label(totals,text="AVG Actual Output Hrs:",font=("Segoe UI",10,"bold")).pack(side="left")
avg_out_lbl = ttk.Label(totals,text="0")
avg_out_lbl.pack(side="left",padx=10)

ttk.Label(totals,text="AVG Util %:",font=("Segoe UI",10,"bold")).pack(side="left")
avg_util_lbl = ttk.Label(totals,text="0")
avg_util_lbl.pack(side="left",padx=10)

root.mainloop()