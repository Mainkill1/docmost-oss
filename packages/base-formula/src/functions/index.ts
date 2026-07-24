/**
 * Function registry aggregator. Importing this module registers every builtin
 * (side-effect imports below), then re-exports the registry API.
 */

import "./math";
import "./string";
import "./date";
import "./logic";
import "./coercion";

export {
  register,
  lookupFn,
  allFunctions,
  paramTypeAt,
  type FnCategory,
  type FnContext,
  type FnImpl,
  type FnDescriptor,
  type ReturnTypeSpec,
} from "./registry";
