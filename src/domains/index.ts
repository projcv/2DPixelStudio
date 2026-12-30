// Registers all built-in universal domain renderers on import
import './anatomyDomain.js';
import './natureDomain.js';
import './historyDomain.js';
import './scienceTechDomain.js';

export {
  registerDomainRenderer,
  renderDomainScene,
  listRegisteredDomains,
  type DomainRenderContext,
  type DomainRendererFn
} from './registry.js';
