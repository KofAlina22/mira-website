export const ROLES = { head_ld: 'Head of L&D', sales_enablement: 'Sales enablement', cro_vp_sales: 'CRO / VP Sales', sales_manager: 'Sales manager', hr: 'HR', other: 'Other' } as const;
export const TEAM_SIZES = { lt50: 'Fewer than 50', '50_100': '50–100', '101_250': '101–250', '251_1000': '251–1,000', gt1000: 'More than 1,000' } as const;
export const CRMS = { salesforce: 'Salesforce', hubspot: 'HubSpot', other: 'Other', none: 'None' } as const;
export const CALL_RECORDINGS = { gong: 'Gong', zoom: 'Zoom', other: 'Other', none: 'None' } as const;
export const APPLICATION_FIELDS = ['company','role','team_size','name','crm','call_recording','goal'] as const;
export type Application = { company: string; role: keyof typeof ROLES; team_size: keyof typeof TEAM_SIZES; name: string | null; crm: keyof typeof CRMS | null; call_recording: keyof typeof CALL_RECORDINGS | null; goal: string | null };
export type FieldErrors = Record<string,string>;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function cleanText(value: string) { return value.replace(/[\u0000-\u001f\u007f-\u009f]/g,'').trim(); }
export function validateApplication(input: Record<string,unknown>) {
  const errors: FieldErrors = {};
  const values: Record<string,string|null> = {};
  for (const field of APPLICATION_FIELDS) {
    const value = input[field];
    if (value != null && typeof value !== 'string') { errors[field]='Must be text.'; values[field]=null; continue; }
    values[field] = typeof value === 'string' ? cleanText(value) || null : null;
  }
  if (!errors.company && (!values.company || [...values.company].length < 2 || [...values.company].length > 120)) errors.company='Enter a company name of 2–120 characters.';
  for (const [field,allowed,required] of [['role',ROLES,true],['team_size',TEAM_SIZES,true],['crm',CRMS,false],['call_recording',CALL_RECORDINGS,false]] as const) {
    if (!errors[field] && ((required && !values[field]) || (values[field] && !Object.hasOwn(allowed,values[field]!)))) errors[field]='Choose a valid option.';
  }
  for (const [field,max] of [['name',100],['goal',500]] as const) if (values[field] && [...values[field]!].length > max) errors[field]=`Use at most ${max} characters.`;
  return { values: values as Application, errors };
}

const TEXT_LIMITS = { email:254,source:80,created_at:64,locale:35,utm_source:120,utm_medium:120,utm_campaign:160,referrer:1024,company_website:200 } as const;
const SUPPORTED = new Set([...Object.keys(TEXT_LIMITS),'early_access_consent','analytics','synthetic',...APPLICATION_FIELDS]);
export function validateRequestEnvelope(input: Record<string,unknown>) {
  const errors: FieldErrors = {};
  const values = {...input};
  if (Object.keys(input).some(key=>!SUPPORTED.has(key))) errors._request='Unsupported request fields.';
  for (const [field,max] of Object.entries(TEXT_LIMITS)) {
    const value=input[field]; if(value == null) continue;
    if(typeof value!=='string') {errors[field]='Must be text.';continue;}
    const clean=cleanText(value); values[field]=clean;
    if([...clean].length>max) errors[field]=`Use at most ${max} characters.`;
  }
  if(input.synthetic!==undefined&&typeof input.synthetic!=='boolean') errors.synthetic='Must be a boolean.';
  if(input.early_access_consent!==undefined&&typeof input.early_access_consent!=='boolean') errors.early_access_consent='Must be a boolean.';
  return {values,errors};
}
