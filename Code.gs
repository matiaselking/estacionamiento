
/**
 * SGE Master - Backend Logic
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('SGE Master - Gestión de Estacionamientos')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getTargetSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const linkedId = props.getProperty('LINKED_SHEET_ID');
  
  if (linkedId) {
    try {
      return SpreadsheetApp.openById(linkedId);
    } catch (e) {
      console.error("No se pudo abrir la hoja con ID: " + linkedId);
    }
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * Vincula una hoja por ID y verifica que tenga la pestaña 'Contratos'
 */
function setLinkedSheetId(id) {
  // Solo el dueño del script puede cambiar la hoja que se usa como base de datos.
  const user = Session.getActiveUser().getEmail();
  if (!user || user !== Session.getEffectiveUser().getEmail()) {
    throw new Error('Solo el dueño de la aplicación puede cambiar la hoja.');
  }
  try {
    const ss = SpreadsheetApp.openById(id);
    let sheet = ss.getSheetByName('Contratos');
    
    // Si no existe, intentamos crearla o avisar
    if (!sheet) {
      sheet = ss.insertSheet('Contratos');
      sheet.appendRow(['indice', 'contrato', 'empresa', 'nombreMostrar', 'rut', 'precio', 'estadoPago', 'statusServicio', 'autos']);
    }

    PropertiesService.getScriptProperties().setProperty('LINKED_SHEET_ID', id);
    
    return { 
      success: true, 
      name: ss.getName(),
      rowCount: sheet.getLastRow() - 1,
      url: ss.getUrl()
    };
  } catch (e) {
    throw new Error("No se pudo acceder a la hoja. Asegúrate de que el ID sea correcto y tengas permisos de edición.");
  }
}

/**
 * Obtiene información básica de la hoja vinculada actualmente
 */
function getSheetMetadata() {
  try {
    const ss = getTargetSpreadsheet();
    const sheet = ss.getSheetByName('Contratos');
    return {
      name: ss.getName(),
      id: ss.getId(),
      rowCount: sheet ? Math.max(0, sheet.getLastRow() - 1) : 0,
      lastUpdated: new Date().toLocaleString()
    };
  } catch (e) {
    return null;
  }
}

function getContractsFromSheet() {
  try {
    const ss = getTargetSpreadsheet();
    let sheet = ss.getSheetByName('Contratos');
    
    if (!sheet) return [];
    
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];
    
    const headers = data[0];
    const rows = data.slice(1);
    
    return rows.map((row, rowIndex) => {
      const obj = {};
      headers.forEach((header, i) => {
        let value = row[i];
        if (header === 'autos' && typeof value === 'string') {
          value = value.split(',').map(v => v.trim()).filter(v => v);
        }
        obj[header] = value;
      });
      obj.rowNumber = rowIndex + 2; 
      return obj;
    });
  } catch (e) {
    throw new Error('Error al leer la hoja: ' + e.message);
  }
}

function saveContractToSheet(contract) {
  const ss = getTargetSpreadsheet();
  const sheet = ss.getSheetByName('Contratos');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  const rowData = headers.map(header => {
    let val = contract[header];
    if (header === 'autos' && Array.isArray(val)) return val.join(', ');
    if (val === undefined) return '';
    // Evita que un texto como =IMPORTXML(...) se ejecute como fórmula en la hoja.
    return typeof val === 'string' && /^[=+\-@]/.test(val) ? "'" + val : val;
  });

  if (contract.rowNumber) {
    sheet.getRange(contract.rowNumber, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }
  return { success: true };
}

/**
 * Consulta a Gemini desde el servidor. La clave se guarda en
 * Configuración del proyecto > Propiedades del script > GEMINI_API_KEY.
 * Solo envía número de contrato, precio y estados: ni nombres, ni RUT, ni teléfonos.
 */
function askAssistant(messages) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('Falta GEMINI_API_KEY en las propiedades del script.');
  const model = props.getProperty('GEMINI_MODEL') || 'gemini-3-pro-preview';

  const contracts = getContractsFromSheet().map(c => ({
    contrato: c.contrato, precio: c.precio, estadoPago: c.estadoPago, statusServicio: c.statusServicio
  }));
  const contents = [{ role: 'user', parts: [{ text: 'CONTRATOS (JSON):\n' + JSON.stringify(contracts) }] }]
    .concat(messages.slice(-12).map(m => ({
      role: m.role === 'ai' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, 4000) }]
    })));

  const response = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Eres un asistente de gestión de morosidad de estacionamientos. Responde en español de Chile, breve y profesional.' }] },
        contents: contents
      })
    });
  const data = JSON.parse(response.getContentText());
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content.parts;
  return parts ? parts.map(p => p.text || '').join('') : 'No pude procesar la solicitud.';
}
