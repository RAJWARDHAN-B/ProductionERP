# Tally Prime Gold Integration — GabrilERP
### Complete Developer Guide: Replacing the Accounts & Purchase Modules with a Tally Bridge

---

> [!IMPORTANT]
> **Yes — integration is absolutely possible.** Tally Prime Gold exposes an XML-over-HTTP gateway (default port `9000`) that any backend can communicate with. Instead of building a database-backed Accounts/Purchase module, GabrilERP will act as the **front-end data entry layer**, and Tally will be the **single source of truth** for all financial records.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [How Tally's Gateway Works](#2-how-tallys-gateway-works)
3. [Tally Prime Gold Setup (One-Time)](#3-tally-prime-gold-setup-one-time)
4. [The Middleware Bridge (Node.js/Express)](#4-the-middleware-bridge-nodejsexpress)
5. [Integration Use Cases & XML Payloads](#5-integration-use-cases--xml-payloads)
   - 5.1 [Push: Purchase Order → Tally](#51-push-purchase-order--tally)
   - 5.2 [Push: Goods Receipt Note (GRN) → Tally](#52-push-goods-receipt-note-grn--tally)
   - 5.3 [Push: Supplier Invoice → Tally](#53-push-supplier-invoice--tally)
   - 5.4 [Fetch: Supplier Ledger Balances](#54-fetch-supplier-ledger-balances)
   - 5.5 [Fetch: Stock Summary](#55-fetch-stock-summary)
   - 5.6 [Fetch: List of Suppliers (Party Masters)](#56-fetch-list-of-suppliers-party-masters)
6. [Frontend Integration Points (React)](#6-frontend-integration-points-react)
7. [Error Handling & Retry Queue](#7-error-handling--retry-queue)
8. [Data Master Mapping Strategy](#8-data-master-mapping-strategy)
9. [Network & Security Considerations](#9-network--security-considerations)
10. [What You Build vs. What Tally Handles](#10-what-you-build-vs-what-tally-handles)
11. [Recommended Folder Structure](#11-recommended-folder-structure)
12. [Implementation Roadmap](#12-implementation-roadmap)

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────┐
│           GabrilERP (React Frontend)             │
│                                                   │
│  PurchaseLayout.jsx   AccountsLayout.jsx          │
│       ↓ API calls          ↓ API calls            │
└──────────────────┬──────────────────┬─────────────┘
                   │                  │
                   ▼                  ▼
     ┌─────────────────────────────────────────┐
     │        Tally Bridge Middleware           │
     │        (Node.js / Express)               │
     │                                          │
     │   /api/tally/push-po                    │
     │   /api/tally/push-grn                   │
     │   /api/tally/push-invoice               │
     │   /api/tally/fetch-suppliers            │
     │   /api/tally/fetch-stock-summary        │
     │   /api/tally/fetch-ledger-balance       │
     │                                          │
     │  + Supabase sync (audit logs, status)   │
     └──────────────┬──────────────────────────┘
                    │  HTTP POST  XML Payload
                    ▼
     ┌──────────────────────────────────────┐
     │      TallyPrime Gold (Port 9000)      │
     │      (Running on office server)       │
     │                                      │
     │  - Creates Vouchers                  │
     │  - Manages Ledgers                   │
     │  - Calculates GST                    │
     │  - Maintains Accounts                │
     └──────────────────────────────────────┘
```

### Data Flow Summary

| Direction | What Happens |
|-----------|-------------|
| **GabrilERP → Tally** (Push) | PO, GRN, Supplier Invoices are created in Tally as vouchers |
| **Tally → GabrilERP** (Pull) | Supplier balances, stock levels, existing masters are fetched for display |
| **Supabase** (Audit) | Tally sync status, timestamps, error logs stored (NOT the financial data itself) |

---

## 2. How Tally's Gateway Works

TallyPrime Gold does **not** use REST/JSON. It uses an **XML-over-HTTP** interface:

1. Tally runs as a local server on port `9000`
2. Your middleware sends `HTTP POST` requests with XML bodies
3. Tally processes and responds with XML

### Two Request Types

| Type | Use Case | XML Tag |
|------|----------|---------|
| `Import` | Push data INTO Tally (create vouchers, masters) | `<TALLYREQUEST>Import</TALLYREQUEST>` |
| `Export` | Pull data OUT OF Tally (fetch reports, balances) | `<TALLYREQUEST>Export</TALLYREQUEST>` |

### Basic Envelope Structure

```xml
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Import OR Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>Vouchers OR Report Name</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>Gabril Industries Pvt Ltd</SVCURRENTCOMPANY>
      </STATICVARIABLES>
    </DESC>
    <DATA>
      <!-- Voucher / Collection payload goes here -->
    </DATA>
  </BODY>
</ENVELOPE>
```

> [!NOTE]
> `SVCURRENTCOMPANY` must exactly match the company name as it appears inside TallyPrime (case-sensitive).

---

## 3. Tally Prime Gold Setup (One-Time)

### Step A: Enable the XML Gateway

1. Open **TallyPrime Gold** and load the company
2. Press `Alt + Z` → **Configure** → **Client/Server Configuration**  
   *(Or go to: Help → Settings → Connectivity)*
3. Set the following:
   - **TallyPrime acts as:** `Both`
   - **Enable ODBC server?:** `Yes`
   - **Port:** `9000` (default, or any open port)
4. Press `Ctrl + A` to save
5. **Restart TallyPrime** when prompted

### Step B: Windows Firewall Rule

Run this in PowerShell (on the Tally server machine) to allow inbound connections on port 9000:

```powershell
New-NetFirewallRule `
  -DisplayName "TallyPrime XML Gateway" `
  -Direction Inbound `
  -Protocol TCP `
  -LocalPort 9000 `
  -Action Allow
```

### Step C: Verify It's Working

Test the gateway with PowerShell (or curl):

```powershell
$xml = @"
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>List of Companies</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
    </DESC>
  </BODY>
</ENVELOPE>
"@

Invoke-WebRequest -Uri "http://localhost:9000" -Method POST -Body $xml -ContentType "text/xml"
```

If you get an XML response listing company names — Tally is ready. ✅

---

## 4. The Middleware Bridge (Node.js/Express)

Create a dedicated **Tally Bridge** backend service. This keeps Tally XML logic away from the React frontend and provides a clean REST/JSON API.

### Setup

```bash
mkdir tally-bridge
cd tally-bridge
npm init -y
npm install express axios xml2js cors dotenv
```

### `tally-bridge/src/tallyClient.js`

```javascript
const axios = require('axios');
const xml2js = require('xml2js');

const TALLY_URL = process.env.TALLY_URL || 'http://localhost:9000';
const COMPANY_NAME = process.env.TALLY_COMPANY || 'Gabril Industries Pvt Ltd';

/**
 * Send an XML payload to Tally and get back a parsed JS object.
 */
async function postToTally(xmlPayload) {
  const response = await axios.post(TALLY_URL, xmlPayload, {
    headers: { 'Content-Type': 'text/xml;charset=utf-8' },
    timeout: 15000, // 15 second timeout
  });
  
  // Parse XML response to JS object
  const parsed = await xml2js.parseStringPromise(response.data, {
    explicitArray: false,
    mergeAttrs: true,
  });
  
  return { raw: response.data, parsed };
}

/**
 * Checks if Tally's response indicates success or failure.
 * Returns { success: bool, created: int, altered: int, errors: [] }
 */
function parseTallyImportResponse(parsed) {
  const lineerror = parsed?.ENVELOPE?.BODY?.DATA?.LINEERROR;
  const created = parseInt(parsed?.ENVELOPE?.BODY?.DATA?.IMPORTRESULT?.CREATED || '0');
  const altered = parseInt(parsed?.ENVELOPE?.BODY?.DATA?.IMPORTRESULT?.ALTERED || '0');
  const errors = lineerror ? [lineerror] : [];
  return { success: created > 0 || altered > 0, created, altered, errors };
}

module.exports = { postToTally, parseTallyImportResponse, COMPANY_NAME };
```

### `tally-bridge/src/index.js` (Express Server)

```javascript
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());

// Route handlers
app.use('/api/tally', require('./routes/purchase'));
app.use('/api/tally', require('./routes/accounts'));
app.use('/api/tally', require('./routes/fetch'));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Tally Bridge running on port ${PORT}`));
```

### `.env`

```env
TALLY_URL=http://192.168.1.X:9000        # IP of the machine running Tally
TALLY_COMPANY=Gabril Industries Pvt Ltd  # EXACT company name from Tally
FRONTEND_ORIGIN=http://localhost:5173
PORT=3001
```

---

## 5. Integration Use Cases & XML Payloads

### 5.1 Push: Purchase Order → Tally

In Tally, a Purchase Order is a `Purchase Order` type voucher.

**Route:** `POST /api/tally/push-po`  
**Body (JSON from React):**
```json
{
  "poNumber": "GIPL/PUR/010/2026-27",
  "date": "2026-10-22",
  "supplierName": "ABC Steel Suppliers",
  "purchaseLedger": "Purchase GST @ 18%",
  "narration": "Raw material procurement",
  "items": [
    { "name": "MS Plate 6mm", "qty": 50, "unit": "KGS", "rate": 85.00 }
  ]
}
```

**`tally-bridge/src/routes/purchase.js`**

```javascript
const express = require('express');
const router = express.Router();
const { postToTally, parseTallyImportResponse, COMPANY_NAME } = require('../tallyClient');

router.post('/push-po', async (req, res) => {
  const { poNumber, date, supplierName, purchaseLedger, narration, items } = req.body;
  
  // Format date: YYYY-MM-DD → YYYYMMDD
  const tallyDate = date.replace(/-/g, '');
  
  // Build inventory lines XML
  const inventoryLines = items.map(item => {
    const amount = (item.qty * item.rate).toFixed(2);
    return `
      <INVENTORYALLOCATIONS.LIST>
        <STOCKITEMNAME>${item.name}</STOCKITEMNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <RATE>${item.rate}/${item.unit.toLowerCase()}</RATE>
        <ACTUALQTY>${item.qty} ${item.unit}</ACTUALQTY>
        <BILLEDQTY>${item.qty} ${item.unit}</BILLEDQTY>
        <AMOUNT>-${amount}</AMOUNT>
        <BATCHALLOCATIONS.LIST>
          <GODOWNNAME>Main Location</GODOWNNAME>
          <BATCHNAME>Primary Batch</BATCHNAME>
          <AMOUNT>-${amount}</AMOUNT>
          <ACTUALQTY>${item.qty} ${item.unit}</ACTUALQTY>
          <BILLEDQTY>${item.qty} ${item.unit}</BILLEDQTY>
        </BATCHALLOCATIONS.LIST>
      </INVENTORYALLOCATIONS.LIST>`;
  }).join('');
  
  const totalAmount = items.reduce((sum, i) => sum + (i.qty * i.rate), 0).toFixed(2);
  
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Import</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>Vouchers</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
      </STATICVARIABLES>
    </DESC>
    <DATA>
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER REMOTEID="${poNumber}" VCHTYPE="Purchase Order" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>Purchase Order</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${poNumber}</VOUCHERNUMBER>
          <PARTYLEDGERNAME>${supplierName}</PARTYLEDGERNAME>
          <PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW>
          <ISINVOICE>Yes</ISINVOICE>
          <NARRATION>${narration || ''}</NARRATION>
          
          <!-- Supplier Ledger (Debit) -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${supplierName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${totalAmount}</AMOUNT>
            ${inventoryLines}
          </LEDGERENTRIES.LIST>
          
          <!-- Purchase Ledger (Credit) -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${purchaseLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${totalAmount}</AMOUNT>
          </LEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

  try {
    const { raw, parsed } = await postToTally(xml);
    const result = parseTallyImportResponse(parsed);
    
    if (result.success) {
      res.json({ success: true, message: `PO ${poNumber} created in Tally`, ...result });
    } else {
      res.status(422).json({ success: false, errors: result.errors, raw });
    }
  } catch (err) {
    res.status(503).json({ success: false, message: 'Tally unreachable', error: err.message });
  }
});

module.exports = router;
```

---

### 5.2 Push: Goods Receipt Note (GRN) → Tally

In Tally, a GRN maps to a `Receipt Note` voucher.

**Route:** `POST /api/tally/push-grn`

```javascript
router.post('/push-grn', async (req, res) => {
  const { grnNumber, date, supplierName, purchaseLedger, poReference, items } = req.body;
  const tallyDate = date.replace(/-/g, '');
  
  const inventoryLines = items.map(item => {
    const amount = (item.qty * item.rate).toFixed(2);
    return `
      <INVENTORYALLOCATIONS.LIST>
        <STOCKITEMNAME>${item.name}</STOCKITEMNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <RATE>${item.rate}/${item.unit.toLowerCase()}</RATE>
        <ACTUALQTY>${item.qty} ${item.unit}</ACTUALQTY>
        <BILLEDQTY>${item.qty} ${item.unit}</BILLEDQTY>
        <AMOUNT>-${amount}</AMOUNT>
        <BATCHALLOCATIONS.LIST>
          <GODOWNNAME>Main Location</GODOWNNAME>
          <BATCHNAME>Primary Batch</BATCHNAME>
          <AMOUNT>-${amount}</AMOUNT>
          <ACTUALQTY>${item.qty} ${item.unit}</ACTUALQTY>
          <BILLEDQTY>${item.qty} ${item.unit}</BILLEDQTY>
        </BATCHALLOCATIONS.LIST>
      </INVENTORYALLOCATIONS.LIST>`;
  }).join('');
  
  const totalAmount = items.reduce((sum, i) => sum + (i.qty * i.rate), 0).toFixed(2);
  const grnRef = `GRN-${grnNumber}`;
  
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Import</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>Vouchers</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
      </STATICVARIABLES>
    </DESC>
    <DATA>
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER REMOTEID="${grnRef}" VCHTYPE="Receipt Note" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>Receipt Note</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${grnRef}</VOUCHERNUMBER>
          <PARTYLEDGERNAME>${supplierName}</PARTYLEDGERNAME>
          <PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW>
          <ISINVOICE>Yes</ISINVOICE>
          <NARRATION>GRN against PO: ${poReference || ''}</NARRATION>
          
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${supplierName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${totalAmount}</AMOUNT>
            ${inventoryLines}
          </LEDGERENTRIES.LIST>
          
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${purchaseLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${totalAmount}</AMOUNT>
          </LEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

  try {
    const { raw, parsed } = await postToTally(xml);
    const result = parseTallyImportResponse(parsed);
    res.json(result.success 
      ? { success: true, message: `GRN-${grnNumber} created in Tally` }
      : { success: false, errors: result.errors }
    );
  } catch (err) {
    res.status(503).json({ success: false, message: 'Tally unreachable', error: err.message });
  }
});
```

---

### 5.3 Push: Supplier Invoice → Tally

A Supplier Invoice maps to a `Purchase` voucher in Tally (with GST ledgers).

**Route:** `POST /api/tally/push-invoice`

```javascript
router.post('/push-invoice', async (req, res) => {
  const { invoiceNumber, date, supplierName, purchaseLedger, 
          gstPercent, subtotal, items } = req.body;
  const tallyDate = date.replace(/-/g, '');
  
  const cgst = (subtotal * (gstPercent / 2) / 100).toFixed(2);
  const sgst = (subtotal * (gstPercent / 2) / 100).toFixed(2);
  const grandTotal = (parseFloat(subtotal) + parseFloat(cgst) + parseFloat(sgst)).toFixed(2);
  
  const inventoryLines = items.map(item => {
    const amount = (item.qty * item.rate).toFixed(2);
    return `
      <INVENTORYALLOCATIONS.LIST>
        <STOCKITEMNAME>${item.name}</STOCKITEMNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <RATE>${item.rate}/${item.unit.toLowerCase()}</RATE>
        <ACTUALQTY>${item.qty} ${item.unit}</ACTUALQTY>
        <BILLEDQTY>${item.qty} ${item.unit}</BILLEDQTY>
        <AMOUNT>-${amount}</AMOUNT>
      </INVENTORYALLOCATIONS.LIST>`;
  }).join('');
  
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Import</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>Vouchers</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
      </STATICVARIABLES>
    </DESC>
    <DATA>
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER REMOTEID="${invoiceNumber}" VCHTYPE="Purchase" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>Purchase</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${invoiceNumber}</VOUCHERNUMBER>
          <PARTYLEDGERNAME>${supplierName}</PARTYLEDGERNAME>
          <PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW>
          <ISINVOICE>Yes</ISINVOICE>
          
          <!-- Party: Supplier Ledger (Credit: money owed to supplier) -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${supplierName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${grandTotal}</AMOUNT>
          </LEDGERENTRIES.LIST>
          
          <!-- Purchase Ledger (Debit: expense recognized) -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${purchaseLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${subtotal}</AMOUNT>
            ${inventoryLines}
          </LEDGERENTRIES.LIST>
          
          <!-- Input CGST -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>Input CGST</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${cgst}</AMOUNT>
          </LEDGERENTRIES.LIST>
          
          <!-- Input SGST -->
          <LEDGERENTRIES.LIST>
            <LEDGERNAME>Input SGST</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${sgst}</AMOUNT>
          </LEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

  try {
    const { raw, parsed } = await postToTally(xml);
    const result = parseTallyImportResponse(parsed);
    res.json(result.success 
      ? { success: true, message: `Invoice ${invoiceNumber} posted to Tally` }
      : { success: false, errors: result.errors }
    );
  } catch (err) {
    res.status(503).json({ success: false, message: 'Tally unreachable', error: err.message });
  }
});
```

---

### 5.4 Fetch: Supplier Ledger Balances

**Route:** `GET /api/tally/fetch-ledger-balance?supplier=ABC+Steel`

```javascript
// In routes/fetch.js
router.get('/fetch-ledger-balance', async (req, res) => {
  const { supplier } = req.query;
  
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>LedgerBalances</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="LedgerBalances" ischkgbl="Yes">
            <TYPE>Ledger</TYPE>
            <FETCH>Name, Parent, OpeningBalance, ClosingBalance</FETCH>
            ${supplier ? `<FILTER>Name="${supplier}"</FILTER>` : ''}
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;

  try {
    const { parsed } = await postToTally(xml);
    const ledgers = parsed?.ENVELOPE?.BODY?.DATA?.COLLECTION?.LEDGER || [];
    const ledgerArray = Array.isArray(ledgers) ? ledgers : [ledgers];
    
    res.json({
      success: true,
      data: ledgerArray.map(l => ({
        name: l.NAME,
        parent: l.PARENT,
        openingBalance: l.OPENINGBALANCE,
        closingBalance: l.CLOSINGBALANCE,
      }))
    });
  } catch (err) {
    res.status(503).json({ success: false, error: err.message });
  }
});
```

---

### 5.5 Fetch: Stock Summary

**Route:** `GET /api/tally/fetch-stock-summary`

```javascript
router.get('/fetch-stock-summary', async (req, res) => {
  const { from, to } = req.query; // e.g. ?from=20260401&to=20261031
  
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>Stock Summary</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
        <EXPLODEFLAG>Yes</EXPLODEFLAG>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
        ${from ? `<SVFROMDATE>${from}</SVFROMDATE>` : ''}
        ${to ? `<SVTODATE>${to}</SVTODATE>` : ''}
      </STATICVARIABLES>
    </DESC>
  </BODY>
</ENVELOPE>`;

  try {
    const { raw } = await postToTally(xml);
    res.set('Content-Type', 'application/xml');
    res.send(raw); // Or parse and return JSON
  } catch (err) {
    res.status(503).json({ success: false, error: err.message });
  }
});
```

---

### 5.6 Fetch: List of Suppliers (Party Masters)

This populates supplier dropdowns in the React frontend directly from Tally.

**Route:** `GET /api/tally/fetch-suppliers`

```javascript
router.get('/fetch-suppliers', async (req, res) => {
  const xml = `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Data</TYPE>
    <ID>SupplierList</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${COMPANY_NAME}</SVCURRENTCOMPANY>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="SupplierList" ischkgbl="Yes">
            <TYPE>Ledger</TYPE>
            <FETCH>Name, ClosingBalance, GSTRegistrationType, PartyGSTIN</FETCH>
            <FILTER>IsCreditor = Yes OR Parent = "Sundry Creditors"</FILTER>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;

  try {
    const { parsed } = await postToTally(xml);
    const ledgers = parsed?.ENVELOPE?.BODY?.DATA?.COLLECTION?.LEDGER || [];
    const arr = Array.isArray(ledgers) ? ledgers : [ledgers];
    
    res.json({
      success: true,
      suppliers: arr.map(l => ({
        name: l.NAME,
        balance: l.CLOSINGBALANCE,
        gstin: l.PARTYGSTIN || '',
        gstType: l.GSTREGISTRATIONTYPE || '',
      }))
    });
  } catch (err) {
    res.status(503).json({ success: false, error: err.message });
  }
});
```

---

## 6. Frontend Integration Points (React)

### `tallyAPI.js` — Shared API Client

```javascript
// frontend/src/services/tallyAPI.js
const BRIDGE_URL = import.meta.env.VITE_TALLY_BRIDGE_URL || 'http://localhost:3001';

export const tallyAPI = {
  // Push a Purchase Order to Tally
  pushPO: (poData) =>
    fetch(`${BRIDGE_URL}/api/tally/push-po`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(poData),
    }).then(r => r.json()),

  // Push a GRN to Tally
  pushGRN: (grnData) =>
    fetch(`${BRIDGE_URL}/api/tally/push-grn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(grnData),
    }).then(r => r.json()),

  // Push a Supplier Invoice to Tally
  pushInvoice: (invoiceData) =>
    fetch(`${BRIDGE_URL}/api/tally/push-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invoiceData),
    }).then(r => r.json()),

  // Fetch all suppliers from Tally
  fetchSuppliers: () =>
    fetch(`${BRIDGE_URL}/api/tally/fetch-suppliers`).then(r => r.json()),

  // Fetch ledger balance for a supplier
  fetchLedgerBalance: (supplierName) =>
    fetch(`${BRIDGE_URL}/api/tally/fetch-ledger-balance?supplier=${encodeURIComponent(supplierName)}`)
      .then(r => r.json()),

  // Fetch stock summary
  fetchStockSummary: (from, to) =>
    fetch(`${BRIDGE_URL}/api/tally/fetch-stock-summary?from=${from}&to=${to}`)
      .then(r => r.json()),
};
```

### Usage in `PurchaseLayout.jsx`

```jsx
import { tallyAPI } from '../../services/tallyAPI';

// In the PO form submit handler:
const handleSubmitPO = async () => {
  setSyncing(true);
  try {
    const result = await tallyAPI.pushPO({
      poNumber: formData.poNumber,
      date: formData.date,
      supplierName: formData.supplier,
      purchaseLedger: formData.purchaseLedger,
      narration: formData.narration,
      items: lineItems,
    });

    if (result.success) {
      toast.success(`✅ PO synced to Tally: ${result.message}`);
    } else {
      toast.error(`❌ Tally Error: ${result.errors?.join(', ')}`);
    }
  } catch (err) {
    toast.error('⚠️ Could not reach Tally. Check if TallyPrime is running.');
  } finally {
    setSyncing(false);
  }
};

// Load suppliers directly from Tally on component mount:
useEffect(() => {
  tallyAPI.fetchSuppliers().then(res => {
    if (res.success) setSuppliers(res.suppliers);
  });
}, []);
```

### Tally Sync Status Badge Component

```jsx
// components/TallySyncBadge.jsx
export function TallySyncBadge({ status }) {
  const configs = {
    synced:   { color: 'bg-emerald-100 text-emerald-800', label: '✅ Synced to Tally' },
    pending:  { color: 'bg-amber-100 text-amber-800',    label: '⏳ Pending Sync' },
    failed:   { color: 'bg-red-100 text-red-800',        label: '❌ Sync Failed' },
    skipped:  { color: 'bg-slate-100 text-slate-600',    label: '⚪ Not Sent' },
  };
  const { color, label } = configs[status] || configs.skipped;
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${color}`}>
      {label}
    </span>
  );
}
```

---

## 7. Error Handling & Retry Queue

Tally can be unavailable (closed, restarting). Use Supabase to store a retry queue.

### Supabase Table: `tally_sync_queue`

```sql
CREATE TABLE public.tally_sync_queue (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  type text NOT NULL,              -- 'po', 'grn', 'invoice'
  reference text NOT NULL,         -- PO number / GRN number / invoice number
  payload jsonb NOT NULL,          -- the full JSON body to re-send
  status text DEFAULT 'pending'    -- 'pending', 'synced', 'failed'
    CHECK (status IN ('pending', 'synced', 'failed')),
  attempts integer DEFAULT 0,
  last_error text,
  created_at timestamptz DEFAULT now(),
  synced_at timestamptz
);
```

### Middleware Retry Logic

```javascript
// In the bridge: on Tally failure, queue the item
async function pushWithRetry(type, reference, payload, xmlGenerator) {
  try {
    const xml = xmlGenerator(payload);
    const { parsed } = await postToTally(xml);
    const result = parseTallyImportResponse(parsed);
    
    if (!result.success) {
      // Log to queue for later retry
      await supabase.from('tally_sync_queue').insert({
        type, reference, payload,
        status: 'failed',
        last_error: result.errors.join('; ')
      });
    }
    return result;
  } catch (err) {
    // Tally offline: queue for later
    await supabase.from('tally_sync_queue').insert({
      type, reference, payload,
      status: 'pending',
      last_error: 'Tally unreachable: ' + err.message
    });
    throw err;
  }
}
```

---

## 8. Data Master Mapping Strategy

> [!WARNING]
> This is the **#1 failure point** in Tally integrations. If names don't match exactly, Tally rejects the voucher silently.

### What Must Pre-Exist in Tally

| GabrilERP Field | Tally Master | Type |
|----------------|-------------|------|
| `supplierName` | Sundry Creditor ledger name | Ledger Master |
| `purchaseLedger` | e.g. "Purchase GST @ 18%" | Ledger Master |
| `items[].name` | Stock Item name | Stock Item Master |
| `items[].unit` | Unit of measure | Unit Master |
| `"Input CGST"`, `"Input SGST"` | GST duty ledgers | Ledger Master |
| `"Main Location"` | Godown/Warehouse | Godown Master |

### Safeguard: Validate Before Push

```javascript
// In the middleware: validate that required masters exist
router.post('/validate-masters', async (req, res) => {
  const { supplierName, stockItems } = req.body;
  
  const suppliersRes = await fetch(`${BRIDGE_URL}/api/tally/fetch-suppliers`).then(r => r.json());
  const supplierNames = suppliersRes.suppliers.map(s => s.name);
  
  const errors = [];
  if (!supplierNames.includes(supplierName)) {
    errors.push(`Supplier "${supplierName}" not found in Tally`);
  }
  // Similar checks for stock items...
  
  res.json({ valid: errors.length === 0, errors });
});
```

---

## 9. Network & Security Considerations

### On-Premise Setup (LAN)

```
Office LAN: 192.168.1.x/24
  Tally Server PC:    192.168.1.10 (port 9000 open)
  Tally Bridge PC:    192.168.1.20 (or same as server)
  GabrilERP users:    192.168.1.x  (browser)
```

- The Tally Bridge runs as a **Windows Service** on the Tally server machine  
- React app calls the Bridge via LAN IP: `http://192.168.1.10:3001`

### Run Bridge as Windows Service (PM2)

```bash
npm install -g pm2
cd tally-bridge
pm2 start src/index.js --name "tally-bridge"
pm2 save
pm2 startup
```

### Remote / Cloud Access

If GabrilERP is accessed from outside the office:
- Use **Ngrok** or **Cloudflare Tunnel** to securely expose the Bridge:
  ```bash
  # One-time setup for development/testing
  ngrok http 3001
  ```
- For production: set up a VPN (WireGuard/OpenVPN) so only office network IPs can reach the Bridge

> [!CAUTION]
> **Never expose port 9000 (Tally gateway) directly to the internet.** Only the Bridge (port 3001) should be accessible, and even that should be behind auth or a VPN.

---

## 10. What You Build vs. What Tally Handles

| Responsibility | GabrilERP (React + Bridge) | TallyPrime Gold |
|---------------|--------------------------|-----------------|
| User Interface for data entry | ✅ | ❌ |
| PO Number generation | ✅ | ❌ |
| 3-way match (PO/GRN/Invoice) | ✅ Display only | ❌ |
| Push PO as voucher | ✅ Bridge sends XML | ✅ Stores it |
| Push GRN as voucher | ✅ Bridge sends XML | ✅ Stores it |
| Push Invoice as voucher | ✅ Bridge sends XML | ✅ Stores it |
| GST calculation | ✅ Shown in UI | ✅ Authoritative |
| Ledger balances | ✅ Fetched from Tally | ✅ Maintained |
| Stock valuations | ✅ Fetched from Tally | ✅ Maintained |
| Balance Sheet / P&L | ❌ Not needed | ✅ Native |
| Trial Balance | ❌ Not needed | ✅ Native |
| GST Returns (GSTR-1/3B) | ❌ Not needed | ✅ Native |
| Audit trail of vouchers | ❌ Not needed | ✅ Native |
| User auth (ERP login) | ✅ Supabase | ❌ |
| Production data | ✅ Supabase | ❌ |
| Tally sync audit log | ✅ Supabase `tally_sync_queue` | ❌ |

---

## 11. Recommended Folder Structure

```
GabrilERP/
├── daily-production-report/
│   └── frontend/src/
│       ├── components/
│       │   ├── purchase/          (existing)
│       │   ├── accounts/          (existing)
│       │   └── TallySyncBadge.jsx ← NEW
│       └── services/
│           └── tallyAPI.js        ← NEW (Tally bridge client)
│
└── tally-bridge/                  ← NEW package
    ├── src/
    │   ├── index.js               (Express server)
    │   ├── tallyClient.js         (XML posting + parsing)
    │   └── routes/
    │       ├── purchase.js        (push-po, push-grn)
    │       ├── accounts.js        (push-invoice)
    │       └── fetch.js           (fetch-suppliers, fetch-stock, fetch-balance)
    ├── .env
    └── package.json
```

---

## 12. Implementation Roadmap

### Phase 1 — Bridge Setup (Week 1)
- [ ] Set up `tally-bridge` Node.js project
- [ ] Configure `TALLY_URL` and `COMPANY_NAME` in `.env`
- [ ] Enable XML Gateway in TallyPrime (port 9000)
- [ ] Open Windows Firewall on Tally server
- [ ] Test connection with PowerShell ping
- [ ] Implement `tallyClient.js` with `postToTally` and response parser
- [ ] Build `GET /api/tally/fetch-suppliers` and test supplier list loads

### Phase 2 — Push Routes (Week 2)
- [ ] Implement `POST /api/tally/push-po`
- [ ] Test with one real PO from Tally test company
- [ ] Implement `POST /api/tally/push-grn`
- [ ] Implement `POST /api/tally/push-invoice` with GST ledger splits
- [ ] Add `validate-masters` endpoint

### Phase 3 — Frontend Integration (Week 3)
- [ ] Create `frontend/src/services/tallyAPI.js`
- [ ] Integrate `pushPO` into `PurchasePOTab.jsx` form submit
- [ ] Integrate `pushGRN` into GRN entry form
- [ ] Integrate `pushInvoice` into Invoice entry form
- [ ] Load supplier dropdown from `fetch-suppliers`
- [ ] Add `TallySyncBadge` to all list views

### Phase 4 — Reliability (Week 4)
- [ ] Create `tally_sync_queue` table in Supabase
- [ ] Add retry logic to middleware
- [ ] Add sync status column to PO, GRN, Invoice records in Supabase
- [ ] Build admin view for pending sync queue
- [ ] Run bridge as PM2 Windows service
- [ ] User acceptance testing with real Tally company data

---

> [!TIP]
> **Start with a Tally test company** during development. Tally allows you to create dummy companies — use one named `"Gabril Test Co"` while building the integration. Once stable, switch `TALLY_COMPANY` env var to the real company name.

> [!NOTE]
> **Tally Prime Gold license advantage:** Since Gold supports multiple concurrent users, your ERP can push/pull data while accounting staff are simultaneously working in Tally — no lock-outs.
