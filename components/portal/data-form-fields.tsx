"use client";

import { entityTypeLabel, entityTypes, filingStatusChoices, filingStatusLabel, scheduleClassLabel, scheduleClasses, type ClientIntake } from "@/lib/client-intake";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

function yesNoSelect(name: string, value: string) {
  return (
    <select id={name} className="h-9 rounded-lg border bg-background px-2" name={name} defaultValue={value}>
      <option value="">Not answered</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </select>
  );
}

export type DataFormPart = "changes" | "taxpayer" | "spouse" | "dependents" | "questions" | "business" | "owners";

export function DataFormFields({ intake, parts }: { intake: ClientIntake; parts: DataFormPart[] }) {
  const show = (part: DataFormPart) => parts.includes(part);
  return (
    <>
      {show("changes") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>What changed</FieldLegend>
          <FieldDescription>Confirm what is different for this return. Leave a saved number blank to keep the last four digits already on file.</FieldDescription>
          <input type="hidden" name="returningClient" value="1" />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="addressCurrent">Is the mailing address still current?</FieldLabel>
              {yesNoSelect("addressCurrent", intake.addressCurrent)}
            </Field>
            <Field>
              <FieldLabel htmlFor="licenseMatchesSsn">Does the name on the driver&apos;s license match the Social Security card?</FieldLabel>
              {yesNoSelect("licenseMatchesSsn", intake.licenseMatchesSsn)}
            </Field>
            <Field>
              <FieldLabel htmlFor="dependentChanges">Are there changes to dependents?</FieldLabel>
              {yesNoSelect("dependentChanges", intake.dependentChanges)}
            </Field>
            <Field>
              <FieldLabel htmlFor="trumpAccount">Sign up a dependent born from 2025 through 2028 for a Trump Account?</FieldLabel>
              {yesNoSelect("trumpAccount", intake.trumpAccount)}
            </Field>
            <Field>
              <FieldLabel htmlFor="received1095a">Did you receive Form 1095-A?</FieldLabel>
              {yesNoSelect("received1095a", intake.received1095a)}
              <FieldDescription>If yes, upload the form with the income documents.</FieldDescription>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="returningConfirmed" value="yes" defaultChecked={intake.returningConfirmed} />
              The answers above are the only changes for this return.
            </label>
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("taxpayer") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>Taxpayer</FieldLegend>
          <FieldGroup>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="dob">Date of birth</FieldLabel>
                <Input id="dob" name="dob" type="date" defaultValue={intake.dob} />
              </Field>
              <Field>
                <FieldLabel htmlFor="occupation">Occupation</FieldLabel>
                <Input id="occupation" name="occupation" defaultValue={intake.occupation} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="licenseNumber">Driver&apos;s license number</FieldLabel>
              <Input id="licenseNumber" name="licenseNumber" autoComplete="off" placeholder={intake.licenseLast4 ? `On file, ending ${intake.licenseLast4}` : ""} />
              <FieldDescription>Stored encrypted. Only the last four digits are shown again.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="filingStatus">Filing status</FieldLabel>
              <select id="filingStatus" className="h-9 rounded-lg border bg-background px-2" name="filingStatus" defaultValue={intake.filingStatus}>
                <option value="">Choose a status</option>
                {filingStatusChoices.map((status) => <option key={status} value={status}>{filingStatusLabel(status)}</option>)}
              </select>
            </Field>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="w2Count">W-2 count</FieldLabel>
                <Input id="w2Count" name="w2Count" inputMode="numeric" defaultValue={intake.w2Count || ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor="scheduleCount">Schedules B, C, D, E, or F</FieldLabel>
                <Input id="scheduleCount" name="scheduleCount" inputMode="numeric" defaultValue={intake.scheduleCount || ""} />
              </Field>
              <Field>
                <FieldLabel htmlFor="stateCount">State returns</FieldLabel>
                <Input id="stateCount" name="stateCount" inputMode="numeric" defaultValue={intake.stateCount || ""} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("spouse") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>Spouse</FieldLegend>
          <FieldDescription>Used when the return is married filing jointly.</FieldDescription>
          <FieldGroup>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="spouseDob">Spouse date of birth</FieldLabel>
                <Input id="spouseDob" name="spouseDob" type="date" defaultValue={intake.spouseDob} />
              </Field>
              <Field>
                <FieldLabel htmlFor="spouseOccupation">Spouse occupation</FieldLabel>
                <Input id="spouseOccupation" name="spouseOccupation" defaultValue={intake.spouseOccupation} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="spouseTaxId">Spouse Social Security number</FieldLabel>
              <Input id="spouseTaxId" name="spouseTaxId" inputMode="numeric" autoComplete="off" placeholder={intake.spouseTaxIdLast4 ? `On file, ending ${intake.spouseTaxIdLast4}` : ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor="spouseLicenseNumber">Spouse driver&apos;s license</FieldLabel>
              <Input id="spouseLicenseNumber" name="spouseLicenseNumber" autoComplete="off" placeholder={intake.spouseLicenseLast4 ? `On file, ending ${intake.spouseLicenseLast4}` : ""} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="spousePhone">Spouse phone</FieldLabel>
                <Input id="spousePhone" name="spousePhone" defaultValue={intake.spousePhone} />
              </Field>
              <Field>
                <FieldLabel htmlFor="spouseEmail">Spouse email</FieldLabel>
                <Input id="spouseEmail" name="spouseEmail" defaultValue={intake.spouseEmail} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("dependents") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>Dependents</FieldLegend>
          <FieldDescription>Up to four. Social Security numbers are stored encrypted. Leave a saved number blank to keep the last four digits.</FieldDescription>
          <FieldGroup>
            {[0, 1, 2, 3].map((index) => {
              const dependent = intake.dependents[index];
              return (
                <div key={index} className="grid gap-3 rounded-lg border border-border px-3 py-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`dependentName${index}`}>Name</FieldLabel>
                    <Input id={`dependentName${index}`} name={`dependentName${index}`} defaultValue={dependent?.name ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`dependentDob${index}`}>Date of birth</FieldLabel>
                    <Input id={`dependentDob${index}`} name={`dependentDob${index}`} type="date" defaultValue={dependent?.dob ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`dependentRelationship${index}`}>Relationship</FieldLabel>
                    <Input id={`dependentRelationship${index}`} name={`dependentRelationship${index}`} defaultValue={dependent?.relationship ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`dependentTaxId${index}`}>Social Security number</FieldLabel>
                    <Input id={`dependentTaxId${index}`} name={`dependentTaxId${index}`} inputMode="numeric" autoComplete="off" placeholder={dependent?.taxIdLast4 ? `On file, ending ${dependent.taxIdLast4}` : ""} />
                  </Field>
                </div>
              );
            })}
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("questions") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>This year</FieldLegend>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="disability">Disability, if any</FieldLabel>
              <Input id="disability" name="disability" defaultValue={intake.disability} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="alimonyDirection">Alimony</FieldLabel>
                <select id="alimonyDirection" className="h-9 rounded-lg border bg-background px-2" name="alimonyDirection" defaultValue={intake.alimonyDirection}>
                  <option value="">None</option>
                  <option value="paid">Paid</option>
                  <option value="received">Received</option>
                </select>
              </Field>
              <Field>
                <FieldLabel htmlFor="alimonyAmount">Amount</FieldLabel>
                <Input id="alimonyAmount" name="alimonyAmount" defaultValue={intake.alimonyAmount} />
              </Field>
              <Field>
                <FieldLabel htmlFor="alimonyDate">Divorce or separation date</FieldLabel>
                <Input id="alimonyDate" name="alimonyDate" type="date" defaultValue={intake.alimonyDate} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="alimonyTaxId">Other person&apos;s Social Security number</FieldLabel>
              <Input id="alimonyTaxId" name="alimonyTaxId" inputMode="numeric" autoComplete="off" placeholder={intake.alimonyTaxIdLast4 ? `On file, ending ${intake.alimonyTaxIdLast4}` : ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor="marketplace">Marketplace health insurance</FieldLabel>
              {yesNoSelect("marketplace", intake.marketplace ? "yes" : "")}
            </Field>
            <Field>
              <FieldLabel htmlFor="inHomeServices">In-home services paid</FieldLabel>
              <Input id="inHomeServices" name="inHomeServices" defaultValue={intake.inHomeServices} />
            </Field>
            <Field>
              <FieldLabel htmlFor="energyHome">Energy-efficient home or vehicle</FieldLabel>
              {yesNoSelect("energyHome", intake.energyHome ? "yes" : "")}
            </Field>
            <Field>
              <FieldLabel htmlFor="energyVehicle">Vehicle make, model, and year</FieldLabel>
              <Input id="energyVehicle" name="energyVehicle" defaultValue={intake.energyVehicle} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="militaryBranch">Military branch</FieldLabel>
                <Input id="militaryBranch" name="militaryBranch" defaultValue={intake.militaryBranch} />
              </Field>
              <Field>
                <FieldLabel htmlFor="militaryState">State of residency</FieldLabel>
                <Input id="militaryState" name="militaryState" maxLength={2} defaultValue={intake.militaryState} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="foreignCountry">Foreign country lived in</FieldLabel>
              <Input id="foreignCountry" name="foreignCountry" defaultValue={intake.foreignCountry} />
            </Field>
            <Field>
              <FieldLabel htmlFor="propertySold">Property sold</FieldLabel>
              <Input id="propertySold" name="propertySold" defaultValue={intake.propertySold} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="propertyPurchase">Purchase price</FieldLabel>
                <Input id="propertyPurchase" name="propertyPurchase" defaultValue={intake.propertyPurchase} />
              </Field>
              <Field>
                <FieldLabel htmlFor="propertyPurchaseDate">Purchase date</FieldLabel>
                <Input id="propertyPurchaseDate" name="propertyPurchaseDate" type="date" defaultValue={intake.propertyPurchaseDate} />
              </Field>
              <Field>
                <FieldLabel htmlFor="propertySalePrice">Sale price</FieldLabel>
                <Input id="propertySalePrice" name="propertySalePrice" defaultValue={intake.propertySalePrice} />
              </Field>
              <Field>
                <FieldLabel htmlFor="propertySaleDate">Sale date</FieldLabel>
                <Input id="propertySaleDate" name="propertySaleDate" type="date" defaultValue={intake.propertySaleDate} />
              </Field>
            </div>
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("business") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>Business</FieldLegend>
          <FieldDescription>The EIN stays on your profile, stored encrypted. Leave that field blank to keep the number on file.</FieldDescription>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="legalName">Registered business name</FieldLabel>
              <Input id="legalName" name="legalName" defaultValue={intake.legalName} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="established">Date established</FieldLabel>
                <Input id="established" name="established" type="date" defaultValue={intake.established} />
              </Field>
              <Field>
                <FieldLabel htmlFor="county">County</FieldLabel>
                <Input id="county" name="county" defaultValue={intake.county} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="entityType">Entity type</FieldLabel>
              <select id="entityType" className="h-9 rounded-lg border bg-background px-2" name="entityType" defaultValue={intake.entityType}>
                <option value="">Choose an entity</option>
                {entityTypes.map((type) => <option key={type} value={type}>{entityTypeLabel(type)}</option>)}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="scheduleClass">Schedule</FieldLabel>
              <select id="scheduleClass" className="h-9 rounded-lg border bg-background px-2" name="scheduleClass" defaultValue={intake.scheduleClass}>
                <option value="">Not a Schedule C, E, or F</option>
                {scheduleClasses.map((item) => <option key={item} value={item}>{scheduleClassLabel(item)}</option>)}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="businessServices">Business services</FieldLabel>
              <Input id="businessServices" name="businessServices" defaultValue={intake.services} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="naics">NAICS</FieldLabel>
                <Input id="naics" name="naics" defaultValue={intake.naics} />
              </Field>
              <Field>
                <FieldLabel htmlFor="stateId">State ID</FieldLabel>
                <Input id="stateId" name="stateId" defaultValue={intake.stateId} />
              </Field>
              <Field>
                <FieldLabel htmlFor="franchiseId">Franchise taxpayer number</FieldLabel>
                <Input id="franchiseId" name="franchiseId" defaultValue={intake.franchiseId} />
              </Field>
              <Field>
                <FieldLabel htmlFor="fileNumber">File number</FieldLabel>
                <Input id="fileNumber" name="fileNumber" defaultValue={intake.fileNumber} />
              </Field>
              <Field>
                <FieldLabel htmlFor="webFile">Web file number</FieldLabel>
                <Input id="webFile" name="webFile" defaultValue={intake.webFile} />
              </Field>
              <Field>
                <FieldLabel htmlFor="taxSchedule">Tax payment schedule</FieldLabel>
                <Input id="taxSchedule" name="taxSchedule" defaultValue={intake.taxSchedule} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="invoiceDelivery">Invoice delivery</FieldLabel>
              <select id="invoiceDelivery" className="h-9 rounded-lg border bg-background px-2" name="invoiceDelivery" defaultValue={intake.invoiceDelivery}>
                <option value="">Choose</option>
                <option value="email">Email</option>
                <option value="mail">Mail</option>
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="hasAssets">Assets</FieldLabel>
              {yesNoSelect("hasAssets", intake.hasAssets ? "yes" : "")}
            </Field>
            {show("taxpayer") ? null : (
              <Field>
                <FieldLabel htmlFor="businessStateCount">State returns</FieldLabel>
                <Input id="businessStateCount" name="stateCount" inputMode="numeric" defaultValue={intake.stateCount || ""} />
              </Field>
            )}
          </FieldGroup>
        </FieldSet>
      ) : null}

      {show("owners") ? (
        <FieldSet className="rounded-lg border border-border px-3 py-3">
          <FieldLegend>Owners and vehicles</FieldLegend>
          <FieldGroup>
            {[0, 1].map((index) => {
              const owner = intake.owners[index];
              return (
                <div key={index} className="grid gap-3 rounded-lg border border-border px-3 py-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`ownerName${index}`}>Owner name</FieldLabel>
                    <Input id={`ownerName${index}`} name={`ownerName${index}`} defaultValue={owner?.name ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`ownerDob${index}`}>Date of birth</FieldLabel>
                    <Input id={`ownerDob${index}`} name={`ownerDob${index}`} type="date" defaultValue={owner?.dob ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`ownerPosition${index}`}>Position</FieldLabel>
                    <Input id={`ownerPosition${index}`} name={`ownerPosition${index}`} defaultValue={owner?.position ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`ownerTaxId${index}`}>Social Security number</FieldLabel>
                    <Input id={`ownerTaxId${index}`} name={`ownerTaxId${index}`} inputMode="numeric" autoComplete="off" placeholder={owner?.taxIdLast4 ? `On file, ending ${owner.taxIdLast4}` : ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`ownerPhone${index}`}>Phone</FieldLabel>
                    <Input id={`ownerPhone${index}`} name={`ownerPhone${index}`} defaultValue={owner?.phone ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`ownerEmail${index}`}>Email</FieldLabel>
                    <Input id={`ownerEmail${index}`} name={`ownerEmail${index}`} defaultValue={owner?.email ?? ""} />
                  </Field>
                </div>
              );
            })}
            {[0, 1].map((index) => {
              const vehicle = intake.vehicles[index];
              return (
                <div key={`vehicle-${index}`} className="grid gap-3 rounded-lg border border-border px-3 py-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`vehicleMake${index}`}>Vehicle make</FieldLabel>
                    <Input id={`vehicleMake${index}`} name={`vehicleMake${index}`} defaultValue={vehicle?.make ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`vehicleModel${index}`}>Model</FieldLabel>
                    <Input id={`vehicleModel${index}`} name={`vehicleModel${index}`} defaultValue={vehicle?.model ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`vehicleYear${index}`}>Year</FieldLabel>
                    <Input id={`vehicleYear${index}`} name={`vehicleYear${index}`} defaultValue={vehicle?.year ?? ""} />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`vehicleVin${index}`}>VIN</FieldLabel>
                    <Input id={`vehicleVin${index}`} name={`vehicleVin${index}`} defaultValue={vehicle?.vin ?? ""} maxLength={17} />
                  </Field>
                </div>
              );
            })}
          </FieldGroup>
        </FieldSet>
      ) : null}
    </>
  );
}
