#!/usr/bin/env node

import * as dotenv from "dotenv";
dotenv.config();

import { Command } from "commander";
import { migrateCommand } from "./commands/migrate";
import { dbCommand } from "./commands/db";

const program = new Command();

program
  .name("observation-framework")
  .description("Provenance-first observation pipeline framework")
  .version("0.1.0");

program.addCommand(migrateCommand);
program.addCommand(dbCommand);

program.parse();
