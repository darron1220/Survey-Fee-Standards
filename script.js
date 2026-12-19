'use strict';

const sectionMapping = {
  '新園段': { file: '2802_Luzhu_Xinyuan_data.json', code: 2802 },
  '中華段': { file: '2833_Luzhu_Zhonghua_data.json', code: 2833 },
};

const $ = (id) => document.getElementById(id);
const districtSelect = $('district');
const sectionSelect = $('section');
const caseTypeSelect = $('case-type');
const partitionFields = $('partition-fields');
const appraisalFields = $('appraisal-fields');
const resultBox = $('result');
const resultText = $('result-text');
const resetBtn = $('reset-btn');

// 快取：同一份 JSON 只抓一次
const jsonCache = new Map();
async function fetchJson(url) {
  if (!jsonCache.has(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}：${url}`);
    jsonCache.set(url, await response.json());
  }
  return jsonCache.get(url);
}

function showResult(message) {
  resultText.textContent = message;
  resultBox.style.display = 'block';
  resetBtn.style.display = 'inline-block';
}

function fillOptions(select, values, placeholder) {
  select.replaceChildren(new Option(placeholder, ''));
  for (const value of values) select.add(new Option(value, value));
}

async function initDistricts() {
  try {
    const data = await fetchJson('district_data.json');
    fillOptions(districtSelect, Object.keys(data), '請選擇行政區');
    districtSelect.addEventListener('change', () => {
      const sections = data[districtSelect.value];
      if (sections) {
        fillOptions(sectionSelect, sections, '請選擇地段');
        sectionSelect.disabled = false;
      } else {
        fillOptions(sectionSelect, [], '請先選擇行政區');
        sectionSelect.disabled = true;
      }
    });
  } catch (error) {
    console.error('Error loading district data:', error);
    showResult('行政區資料讀取錯誤，請重新整理頁面');
  }
}

// 依案件類型顯示專用欄位：鑑界→鑑定點數；分割→分割線段／確認點數
caseTypeSelect.addEventListener('change', () => {
  appraisalFields.style.display = caseTypeSelect.value === '鑑界案件' ? 'block' : 'none';
  partitionFields.style.display = caseTypeSelect.value === '分割案件' ? 'block' : 'none';
});

function readNonNegativeInt(id, label) {
  const raw = $(id).value.trim();
  const value = Number(raw);
  if (raw === '' || !Number.isInteger(value) || value < 0) {
    throw new Error(`${label}必須是非負整數`);
  }
  return value;
}

function getBaseFee(area, tiers) {
  const tier = tiers.find((t) => area >= t.min && (t.max === null || area < t.max));
  if (!tier) throw new Error(`面積 ${area} 不在收費級距內`);
  return tier.baseFee;
}

async function calculateFee(landData, caseType, inputs) {
  const area = Number(landData.登記面積 ?? landData.面積);
  if (!Number.isFinite(area) || area < 0) throw new Error('此地號的登記面積資料異常');

  const feeData = await fetchJson('fee_standards.json');
  const feeStandard = feeData.find((item) => item['案件類型'] === caseType);
  if (!feeStandard) throw new Error('費用資料錯誤：找不到案件類型');

  const baseFee = getBaseFee(area, feeStandard.tiers);
  let extraFee = 0;
  if (caseType === '鑑界案件') {
    // 依鑑定點數計收，5 點為 1 單位（不足 1 單位以 1 單位計）
    const { pointsPerUnit, unitFee } = feeStandard.survey;
    extraFee = Math.ceil(inputs.appraisalPoints / pointsPerUnit) * unitFee;
  } else if (caseType === '分割案件') {
    extraFee = inputs.partitionLines * feeStandard.lineFee
      + inputs.confirmationPoints * feeStandard.confirmationFee;
  }
  showResult(`總施測費用: ${baseFee + extraFee} 元 (基本費 ${baseFee} + 加收 ${extraFee})`);
}

$('land-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const district = districtSelect.value;
  const section = sectionSelect.value;
  const landNumber = $('land-number').value.trim();
  const caseType = caseTypeSelect.value;

  if (!district || !section || !landNumber || !caseType) {
    showResult('請完整填寫表單');
    return;
  }
  if (!/^\d{8}$/.test(landNumber)) {
    showResult('地號必須是 8 位數字（如 320-1 為 03200001）');
    return;
  }
  const mapping = sectionMapping[section];
  if (!mapping) {
    showResult('目前僅支援『新園段』與『中華段』的查詢');
    return;
  }

  try {
    const inputs = caseType === '鑑界案件'
      ? { appraisalPoints: readNonNegativeInt('appraisal-points', '鑑定點數') }
      : {
          partitionLines: readNonNegativeInt('partition-lines', '分割線段數'),
          confirmationPoints: readNonNegativeInt('confirmation-points', '確認點數'),
        };
    const data = await fetchJson(mapping.file);
    const landData = data.find(
      (item) => Number(item.地段) === mapping.code && Number(item.地號) === Number(landNumber),
    );
    if (!landData) {
      showResult('未找到此地號的資料');
      return;
    }
    await calculateFee(landData, caseType, inputs);
  } catch (error) {
    console.error(error);
    showResult(error.message || '資料讀取錯誤');
  }
});

resetBtn.addEventListener('click', () => {
  $('land-form').reset();
  resultBox.style.display = 'none';
  resultText.textContent = '';
  resetBtn.style.display = 'none';
  fillOptions(sectionSelect, [], '請先選擇行政區');
  sectionSelect.disabled = true;
  appraisalFields.style.display = 'none';
  partitionFields.style.display = 'none';
});

initDistricts();
