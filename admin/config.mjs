// Keep the optional GitHub editor in sync with the fields used by the local dashboard.
// Run "node admin/config.mjs" after changing fields.mjs.
import {writeFileSync} from 'node:fs';
import {schema} from './fields.mjs';

function fieldsYaml(fields, indent) {
  const pad = ' '.repeat(indent);
  return fields.map(({fields:children, ...field}) => {
    if (!children) return pad + '- ' + JSON.stringify(field);
    const object = field.list ? field : {...field, collapsible:{collapsed:true}};
    const properties = Object.entries(object)
      .map(([key,value]) => key + ': ' + JSON.stringify(value))
      .join('\n' + pad + '  ');
    return pad + '- ' + properties + '\n' + pad + '  fields:\n' + fieldsYaml(children, indent + 4);
  }).join('\n');
}

const config = `# Generated from admin/fields.mjs with node admin/config.mjs
media:
  input: assets/web
  output: /assets/web
content:
  - name: website
    label: AF Waterproofing
    type: file
    path: content/site.json
    format: json
    fields:
${fieldsYaml(schema, 6)}
`;
writeFileSync(new URL('../.pages.yml', import.meta.url),config);
