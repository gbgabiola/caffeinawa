import {
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { isDrinkOptions } from '@caffeinawa/types';
@ValidatorConstraint({ name: 'drinkOptions', async: false })
export class DrinkOptionsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return isDrinkOptions(value);
  }
  defaultMessage() {
    return 'Configure both size prices, available temperatures and valid add-ons.';
  }
}
