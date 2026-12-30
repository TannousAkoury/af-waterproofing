// This schema drives the local editor and the hosted Pages CMS configuration.
const field = (name, label, type = 'string', extra = {}) => ({name, label, type, required:true, ...extra});
const group = (name, label, fields) => field(name, label, 'object', {fields});
const list = (name, label, fields, summary = 'title') => ({
  ...group(name, label, fields),
  list:{min:1, collapsible:{collapsed:true, summary:'{fields.' + summary + '}'}}
});
const title = field('title', 'Heading');
const eyebrow = field('eyebrow', 'Section label');
const description = field('description', 'Description', 'text');
const image = field('image', 'Photo', 'image');
const alt = field('alt', 'Image description');
const button = (key = 'button', label = 'Button') => group(key, label, [
  field('label', 'Button text'), field('link', 'Destination')
]);
const intro = group('intro','Page header',[eyebrow, title, description, image]);
const section = (key, label) => group(key, label, [eyebrow, title, button()]);
const split = (key, label) => group(key, label, [
  eyebrow, title, field('paragraph', 'First paragraph', 'text'),
  field('more', 'Second paragraph', 'text', {required:false}), image, alt, button()
]);
const metadata = group('search','Search results',[field('title','Page title'),description]);
const id = field('id', 'Link ID', 'string', {description:'Use lowercase letters, numbers and dashes. Keep existing IDs to preserve links.'});
const feature = field('feature','Homepage order','number',{default:0,required:false,
  description:'Choose 1, 2 or 3 to feature this item. Leave at 0 for the regular list.'});
const metric = (name, label) => group(name, label, [field('value','Number'),field('label','Label')]);
const model = (name, label) => group(name, label, [title,description,field('image','Fallback photo','image'),button()]);
export const pages = {
  home:'index.html',about:'about.html',services:'services.html',process:'Process.html',
  projects:'projects.html',contact:'contact.html',guide:'preview-3d.html',site:'index.html'
};

export const schema = [
  group('home','Home',[
    group('hero','Main banner',[eyebrow, field('title','Headline, first line'),
      field('subtitle','Headline, second line','string',{required:false}),description,
      button('primary','Primary button'),button('secondary','Secondary button')]),
    list('slides','Slideshow',[image,alt,field('mobile','Mobile photo','image',{required:false,
      description:'If empty, the main photo is used at every screen size.'}),
      field('flip','Mirror photo','boolean',{required:false,default:false})], 'alt'),
    section('services','Services section'),split('approach','Our approach'),
    section('projects','Featured projects'),metadata
  ]),
  group('about','About us',[split('intro','Introduction'),split('approach','Our approach'),metadata]),
  group('services','Services',[intro,
    list('items','Services',[field('title','Service name'),description,image,alt,
      field('label','Button text','string',{default:'Request an inspection'}),
      field('link','Custom destination','string',{required:false,description:'Leave empty to open the inspection form with this service selected.'}),
      feature,field('shortTitle','Homepage name','string',{required:false}),id]),metadata
  ]),
  group('process','Our process',[intro,
    list('steps','Process steps',[title,description,image,alt]),section('guide','3D guide link'),metadata]),
  group('projects','Projects',[intro,
    list('items','Projects',[field('title','Project name'),image,alt,feature,id]),metadata]),
  group('contact','Contact',[
    group('intro','Introduction',[eyebrow,title,description,field('phoneLabel','Phone label'),
      field('chatLabel','WhatsApp label'),field('chat','WhatsApp link text'),field('emailLabel','Email label'),
      field('areaLabel','Service area label'),field('area','Service area')]),
    group('form','Inspection form',[title,field('name','Name label'),field('location','Location label'),
      field('service','Service label'),field('general','Default service'),field('details','Details label'),
      field('placeholder','Example message','text'),field('submit','WhatsApp button text'),field('note','Note below button','text')]),metadata]),
  group('guide','3D guide',[group('intro','Introduction',[eyebrow,title,description]),
    model('slab','Concrete slab'),model('wall','Wall repair'),metadata]),
  group('site','Site settings',[
    group('contact','Contact details',[field('phone','Phone number'),field('whatsapp','WhatsApp number'),
      field('email','Email address'),field('instagram','Instagram URL')]),
    group('brand','Logo and name',[field('name','Company name'),field('logo','Custom logo','image',{
      required:false,description:'Leave empty to use the original AF logo.'})]),
    group('colors','Colors',[field('primary','Buttons and links','color'),field('accent','Accent','color')]),
    group('navigation','Navigation',['home','about','services','process','projects','contact'].map(key =>
      field(key, key[0].toUpperCase() + key.slice(1)))),
    group('banner','Inspection banner',[title,description,button()]),
    group('footer','Footer',[description,field('explore','Menu heading'),field('services','Services heading'),
      field('contact','Contact heading'),field('allServices','All services link'),field('copyright','Copyright')]),
    group('numbers','Company figures',[metric('years','Experience'),metric('repairs','Leaks repaired'),
      metric('projects','Completed projects'),field('services','Service count label'),metric('companies','Sister companies')])
  ])
];

export function validDestination(link) {
  if (!link || /[\\\u0000-\u001f]/.test(link) || link.startsWith('//')) return false;
  try {
    return ['https:', 'http:', 'tel:', 'mailto:'].includes(new URL(link, 'https://site.invalid/').protocol);
  } catch { return false; }
}

export function validate(content, media) {
  function visit(record, fields, where) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return 'Invalid section ' + where;
    for (const f of fields) {
      const value = record[f.name];
      const path = where + ' / ' + f.label;
      if (!f.required && (value == null || value === '')) continue;
      if (f.list) {
        if (!Array.isArray(value) || !value.length) return path + ' needs at least one item.';
        const ids = new Set();
        for (const [i, row] of value.entries()) {
          const issue = visit(row, f.fields, path + ' ' + (i+1));
          if (issue) return issue;
          if (row.id && ids.has(row.id)) return path + ' has a duplicate link ID.';
          ids.add(row.id);
        }
      } else if (f.fields) {
        const issue = visit(value, f.fields, path);
        if (issue) return issue;
      } else if (f.type === 'boolean') {
        if (typeof value !== 'boolean') return path + ' must be on or off.';
      } else if (f.type === 'number') {
        if (!Number.isInteger(value) || value < 0 || value > 3) return path + ' must be 0, 1, 2 or 3.';
      } else {
        if (typeof value !== 'string' || !value.trim()) return path + ' is required.';
        if (f.type === 'color' && !/^#[0-9a-f]{6}$/i.test(value)) return path + ' needs a color.';
        if (f.type === 'image' && !media.includes(value.replace(/^\//,''))) return path + ' needs an available image.';
        if (f.name === 'link' && !validDestination(value)) return path + ' needs a page, URL, phone or email link.';
        if (f.name === 'id' && !/^[a-z][a-z0-9-]{0,70}$/.test(value)) return path + ' must start with a lowercase letter and contain only lowercase letters, dashes and digits.';
        if (f.name === 'email' && !/^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(value)) return 'Enter a valid contact email.';
        if (['phone','whatsapp'].includes(f.name) && !/^\+?[\d ()-]+$/.test(value)) return path + ' needs a valid number.';
        if (['phone','whatsapp'].includes(f.name) && !/^\d{7,15}$/.test(value.replace(/\D/g,''))) return path + ' needs a number with country code.';
        if (f.name === 'instagram' && !/^https:\/\/[^\s]+$/i.test(value)) return 'Enter an HTTPS address for Instagram.';
      }
    }
    return '';
  }
  return visit(content, schema, 'Website');
}
